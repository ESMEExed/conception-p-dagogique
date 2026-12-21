import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { cadrageDe, chargerElearning, ErreurElearning, type Elearning, type Generation } from "./donnees";
import { lignesEcrans, type EcranIA, type ScenarioIA, type Storyboard } from "./storyboard";
import type { LigneTransposition } from "./regles";
import type { SourceStoryboard } from "./ia";
import { supportDuFormateur } from "@/lib/livrables/source-depot";
import { texteSource } from "@/lib/livrables/source";
import { lireReglagesModule, NOM_VALIDATION_SIMPLE } from "./simple";

/** Texte du support déjà lu (une fonction relaie plusieurs modules : on ne relit pas le fichier). */
const supportsLus = new Map<string, string>();
async function texteSupport(supabase: SupabaseClient, programmeId: string, fichierId: string): Promise<string> {
  const deja = supportsLus.get(fichierId);
  if (deja) return deja;
  const r = await supportDuFormateur(supabase, programmeId, { fichierId, mode: "reprise" });
  if ("erreur" in r) throw new ErreurElearning(`${r.erreur} Déposez à nouveau le support de cours, puis relancez la création.`);
  const texte = texteSource(r);
  if (supportsLus.size > 20) supportsLus.clear();
  supportsLus.set(fichierId, texte);
  return texte;
}

export type AppelsStoryboard = {
  scenario: (s: SourceStoryboard, modele: string) => Promise<{ sortie: ScenarioIA; modele: string }>;
  ecrans: (s: SourceStoryboard, scenario: Storyboard, n: number, modele: string) => Promise<{ ecrans: EcranIA[]; modele: string }>;
};

/** Ce que reçoit l'IA : la copie figée (intitulé, objectifs, déroulé), le cadrage et la transposition validée. */
export async function sourceStoryboard(supabase: SupabaseClient, e: Elearning, lignes: LigneTransposition[]): Promise<SourceStoryboard> {
  const d = await chargerDeroule(supabase, e.programme_id);
  if (!d) throw new ErreurElearning("La formation d’origine est introuvable.");
  const r = lireReglagesModule(e.reglages);
  const simple: SourceStoryboard["simple"] = r.mode !== "simple"
    ? undefined
    : r.source?.type === "support"
      ? { origine: "support", support: await texteSupport(supabase, e.programme_id, r.source.fichier_id) }
      : { origine: "deroule" };
  return {
    simple,
    titre: e.titre, objectifs: e.objectifs, fiche: d.fiche, deroule: e.source_deroule, cadrage: cadrageDe(e),
    lignes: lignes.map((l) => ({
      ordre: l.ordre, bloc_titre: l.bloc_titre, objectif: l.objectif, bloom: l.bloom, decision: l.decision, type_activite: l.type_activite,
      activite: l.activite, justification: l.justification, duree_elearning_min: l.duree_elearning_min, alerte: l.alerte,
    })),
    bilan: (e.bilan.objectifs ?? []).map((o) => ({ numero: o.numero, atteignable_distance: o.atteignable_distance, temps_synchrone: o.temps_synchrone })),
  };
}

/**
 * Rédige le storyboard pas à pas : d'abord le scénario (qui remplace les anciens écrans), puis
 * les écrans d'un module à chaque appel. S'arrête quand le budget de temps est dépassé
 * (`reste` : il faut passer la main), quand tout est écrit, en cas d'échec, ou si la tâche a
 * été relancée entre-temps (`lancement` ne correspond plus).
 */
export async function poursuivreStoryboard(
  supabase: SupabaseClient,
  id: string,
  lancement: string,
  o: {
    modele: string;
    /** Mode simple : modèle de rédaction des écrans (le plan reste au modèle de conception). */
    modeleEcrans?: string;
    budgetMs: number; appels: AppelsStoryboard; messageErreur: (e: unknown) => string; source?: typeof sourceStoryboard;
  },
): Promise<{ reste: boolean; suite?: "production" }> {
  const t0 = Date.now();
  while (Date.now() - t0 < o.budgetMs) {
    const c = await chargerElearning(supabase, id);
    const g = c?.e.generation;
    if (!c || !g || g.tache !== "storyboard" || g.statut !== "en_cours" || g.debut !== lancement) return { reste: false };
    const sb = c.e.storyboard ?? {};
    const ecrire = (storyboard: Storyboard | null, generation: Generation) =>
      supabase.from("elearnings").update(storyboard ? { storyboard, generation } : { generation }).eq("id", id);
    try {
      const s = await (o.source ?? sourceStoryboard)(supabase, c.e, c.lignes);
      if (sb.lancement !== lancement) {
        const r = await o.appels.scenario(s, o.modele);
        const { error } = await supabase.from("elearning_ecrans").delete().eq("elearning_id", id);
        if (error) throw new ErreurElearning(error.message);
        const nouveau: Storyboard = { ...r.sortie, lancement, ecrits: 0, modele: r.modele };
        await ecrire(nouveau, { ...g, maj: new Date().toISOString(), message: `Scénario écrit (${r.sortie.modules.length} modules) : rédaction des écrans…` });
        continue;
      }
      const total = sb.modules?.length ?? 0;
      const n = (sb.ecrits ?? 0) + 1;
      if (n <= total) {
        const r = await o.appels.ecrans(s, sb, n, s.simple ? (o.modeleEcrans ?? o.modele) : o.modele);
        await supabase.from("elearning_ecrans").delete().eq("elearning_id", id).eq("module", n);
        const { error } = await supabase.from("elearning_ecrans").insert(lignesEcrans(n, r.ecrans).map((l) => ({ ...l, elearning_id: id })));
        if (error) throw new ErreurElearning(error.message);
      }
      const fini = n >= total;
      const fin = new Date().toISOString();
      if (fini && s.simple) {
        // Mode simple : le storyboard est validé d'office et la production des activités enchaîne,
        // sous le même lancement (la validation du contrôle reste humaine).
        const validations = { ...c.e.validations, storyboard: { par: g.par ?? "", nom: NOM_VALIDATION_SIMPLE, le: fin } };
        const modules = Array.from({ length: total }, (_, i) => i + 1);
        const suite: Generation = {
          tache: "production", libelle: "Création du module", statut: "en_cours", par: g.par, debut: lancement, maj: fin,
          file: modules, total, message: `Écrans écrits : activités du chapitre 1 sur ${total}…`,
        };
        const { error } = await supabase.from("elearnings").update({ storyboard: { ...sb, ecrits: total }, validations, etape: "production", generation: suite }).eq("id", id);
        if (error) throw new ErreurElearning(error.message);
        return { reste: false, suite: "production" };
      }
      await ecrire(
        { ...sb, ecrits: Math.min(n, total) },
        fini ? { ...g, statut: "pret", maj: fin, fin, message: undefined } : { ...g, maj: fin, message: `Écrans du module ${n} sur ${total} écrits…` },
      );
      if (fini) return { reste: false };
    } catch (e) {
      console.error("Storyboard e-learning :", e);
      await ecrire(null, { ...g, statut: "echec", message: o.messageErreur(e).slice(0, 500), fin: new Date().toISOString() });
      return { reste: false };
    }
  }
  return { reste: true };
}
