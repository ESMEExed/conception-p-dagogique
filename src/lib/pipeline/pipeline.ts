import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { messageErreurIA } from "@/lib/ia/client";
import { appelerEtape, type AppelEtape } from "@/lib/ia/executer-etape";
import { blocsSystemePipeline, messageEtape } from "@/lib/ia/prompts-pipeline";
import { heuresDe } from "@/lib/fiche/regles";
import { chargerFiche, contexteCatalogue, modeles, type FicheChargee } from "@/lib/programmes";
import { controlerSortie, type ContexteControle, type Controles } from "./controles";
import { ETAPES, etape as definition, type DefinitionEtape, type UsageModele } from "./etapes";
import { SCHEMAS_SORTIE, SortieTexteSchema, type SortieTexte } from "./schemas";

export class ErreurPipeline extends Error {}

export type StatutEtape = "a_faire" | "en_cours" | "termine" | "obsolete" | "erreur";

export type Consigne = {
  code: string;
  texte: string;
  usage: UsageModele;
  definitif: boolean;
  personnalisee: boolean;
  modifie_le: string | null;
};

export type EtatEtape = DefinitionEtape & {
  consigne: Consigne;
  statut: StatutEtape;
  sortie: unknown;
  controles: Controles;
  modele: string | null;
  usage: Record<string, number>;
  precision: string;
  erreur: string | null;
  modifie_main: boolean;
  termine_le: string | null;
  /** La consigne a changé depuis la dernière exécution de cette étape. */
  consigne_modifiee: boolean;
  /** Toutes les étapes précédentes sont terminées. */
  executable: boolean;
};

export type Pipeline = { programme: FicheChargee; etapes: EtatEtape[] };

/** Délai au-delà duquel une exécution « en cours » est considérée comme interrompue. */
const DELAI_EN_COURS_MS = 10 * 60 * 1000;

export const empreinte = (texte: string) => createHash("sha256").update(texte.trim()).digest("hex").slice(0, 16);

/** Consigne effective de chaque étape : texte de l'admin s'il existe, sinon le brouillon. */
export async function consignes(supabase: SupabaseClient): Promise<Map<string, Consigne>> {
  const { data, error } = await supabase.from("pipeline_prompts").select("code, consigne, usage_modele, definitif, updated_at");
  if (error) throw new Error(`Lecture des consignes impossible : ${error.message}`);
  const lignes = new Map((data ?? []).map((l) => [l.code as string, l]));
  return new Map(
    ETAPES.map((e) => {
      const l = lignes.get(e.code);
      return [
        e.code,
        l
          ? { code: e.code, texte: l.consigne, usage: l.usage_modele, definitif: l.definitif, personnalisee: true, modifie_le: l.updated_at }
          : { code: e.code, texte: e.brouillon, usage: e.usage_defaut, definitif: false, personnalisee: false, modifie_le: null },
      ];
    }),
  );
}

export function contexteControle(p: FicheChargee): ContexteControle {
  const jours = p.fiche?.duree_jours ?? 1;
  return { duree_jours: jours, duree_heures: heuresDe(jours), nb_objectifs: p.fiche?.objectifs.length ?? 0, thematique: p.thematique };
}

type LigneEtape = {
  etape: string;
  statut: string;
  sortie: unknown;
  controles: Controles | null;
  modele: string | null;
  entree: { usage?: Record<string, number> } | null;
  consigne_relance: string;
  erreur: string | null;
  modifie_main: boolean;
  termine_le: string | null;
  empreinte_prompt: string | null;
  updated_at: string;
};

export async function chargerPipeline(supabase: SupabaseClient, programmeId: string): Promise<Pipeline | null> {
  const programme = await chargerFiche(supabase, programmeId);
  if (!programme) return null;
  const [cons, { data, error }] = await Promise.all([
    consignes(supabase),
    supabase
      .from("pipeline_etapes")
      .select("etape, statut, sortie, controles, modele, entree, consigne_relance, erreur, modifie_main, termine_le, empreinte_prompt, updated_at")
      .eq("programme_id", programmeId)
      .like("etape", "PROMPT%"),
  ]);
  if (error) throw new Error(`Lecture du pipeline impossible : ${error.message}`);
  const lignes = new Map(((data ?? []) as LigneEtape[]).map((l) => [l.etape, l]));

  let precedentesTerminees = true;
  const etapes = ETAPES.map((def): EtatEtape => {
    const l = lignes.get(def.code);
    const consigne = cons.get(def.code)!;
    let statut = (l?.statut ?? "a_faire") as StatutEtape;
    // Une exécution interrompue (serveur arrêté, délai dépassé) ne doit pas bloquer l'étape.
    if (statut === "en_cours" && l && Date.now() - new Date(l.updated_at).getTime() > DELAI_EN_COURS_MS) statut = "erreur";
    const e: EtatEtape = {
      ...def,
      consigne,
      statut,
      sortie: l?.sortie ?? null,
      controles: { erreurs: l?.controles?.erreurs ?? [], alertes: l?.controles?.alertes ?? [] },
      modele: l?.modele ?? null,
      usage: l?.entree?.usage ?? {},
      precision: l?.consigne_relance ?? "",
      erreur: statut === "erreur" ? (l?.erreur ?? "L’exécution a été interrompue : relancez l’étape.") : null,
      modifie_main: l?.modifie_main ?? false,
      termine_le: l?.termine_le ?? null,
      consigne_modifiee: Boolean(l?.empreinte_prompt && l.empreinte_prompt !== empreinte(consigne.texte)),
      executable: precedentesTerminees,
    };
    precedentesTerminees &&= statut === "termine";
    return e;
  });
  return { programme, etapes };
}

/** Sortie d'une étape utilisable dans un export : terminée et sans erreur de contrôle. */
export function sortieExportable<T>(p: Pipeline, code: string): { sortie: T } | { erreur: string } {
  const e = p.etapes.find((x) => x.code === code);
  if (!e || e.statut !== "termine" || !e.sortie) return { erreur: `L’étape ${code} · ${e?.titre ?? ""} n’est pas terminée.` };
  if (e.controles.erreurs.length) return { erreur: `L’étape ${code} · ${e.titre} présente des erreurs à corriger avant l’export.` };
  return { sortie: e.sortie as T };
}

async function ecrireEtape(supabase: SupabaseClient, programmeId: string, def: DefinitionEtape, champs: Record<string, unknown>) {
  const { error } = await supabase
    .from("pipeline_etapes")
    .upsert({ programme_id: programmeId, etape: def.code, ordre: def.ordre, ...champs }, { onConflict: "programme_id,etape" });
  if (error) throw new ErreurPipeline(`Enregistrement de l’étape impossible : ${error.message}`);
}

async function invaliderSuite(supabase: SupabaseClient, programmeId: string, ordre: number): Promise<number> {
  const { data, error } = await supabase.rpc("pipeline_invalider_suite", { p_programme: programmeId, p_ordre: ordre });
  if (error) throw new ErreurPipeline(`Mise à jour des étapes suivantes impossible : ${error.message}`);
  return Number(data ?? 0);
}

export type ResultatExecution = { statut: "termine" | "erreur"; controles?: Controles; erreur?: string; invalidees: number };

/**
 * Exécute une étape : contexte (fiche + sorties précédentes), appel à Claude, contrôles
 * déterministes, enregistrement. Les étapes suivantes déjà terminées passent « à relancer ».
 */
export async function executerEtape(
  supabase: SupabaseClient,
  programmeId: string,
  code: string,
  opts: { precision?: string; profilId: string; appel?: AppelEtape },
): Promise<ResultatExecution> {
  const def = definition(code);
  if (!def) throw new ErreurPipeline("Étape inconnue.");
  const p = await chargerPipeline(supabase, programmeId);
  if (!p) throw new ErreurPipeline("Programme introuvable.");
  if (!p.programme.fiche) throw new ErreurPipeline("Ce programme n’a pas encore de fiche : le pipeline part de la fiche.");
  const etat = p.etapes.find((e) => e.code === code)!;
  if (!etat.executable) throw new ErreurPipeline("Terminez d’abord les étapes précédentes, dans l’ordre.");
  if (etat.statut === "en_cours") throw new ErreurPipeline("Cette étape est déjà en cours d’exécution.");

  const precision = (opts.precision ?? "").trim().slice(0, 2000);
  await ecrireEtape(supabase, programmeId, def, { statut: "en_cours", erreur: null, consigne_relance: precision, lance_par: opts.profilId });

  try {
    const [ctx, m] = await Promise.all([contexteCatalogue(supabase), modeles(supabase)]);
    const { fiche, ref } = p.programme;
    const programme = { ref, duree_heures: heuresDe(fiche.duree_jours), ...fiche };
    const precedentes = p.etapes
      .filter((e) => e.ordre < def.ordre)
      .map((e) => ({ code: e.code, titre: e.titre, sortie: e.sortie }));

    const resultat = await (opts.appel ?? appelerEtape)({
      modele: etat.consigne.usage === "courant" ? m.courant : m.conception,
      usage: etat.consigne.usage,
      type: def.type_sortie,
      system: await blocsSystemePipeline(ctx),
      contenu: messageEtape({ programme, precedentes, etape: def, consigne: etat.consigne.texte, precision }),
    });

    const sortie = SCHEMAS_SORTIE[def.type_sortie].parse(resultat.sortie);
    const controles = controlerSortie(def.type_sortie, sortie, contexteControle(p.programme));
    await ecrireEtape(supabase, programmeId, def, {
      statut: "termine",
      sortie,
      controles,
      modele: resultat.modele,
      entree: { usage: resultat.usage },
      empreinte_prompt: empreinte(etat.consigne.texte),
      modifie_main: false,
      termine_le: new Date().toISOString(),
      erreur: null,
    });
    const invalidees = await invaliderSuite(supabase, programmeId, def.ordre);
    return { statut: "termine", controles, invalidees };
  } catch (e) {
    const erreur = e instanceof ErreurPipeline ? e.message : messageErreurIA(e);
    await ecrireEtape(supabase, programmeId, def, { statut: "erreur", erreur });
    return { statut: "erreur", erreur, invalidees: 0 };
  }
}

/** Correction à la main d'une étape d'analyse ; les étapes suivantes passent « à relancer ». */
export async function modifierSortieTexte(
  supabase: SupabaseClient,
  programmeId: string,
  code: string,
  valeur: SortieTexte,
): Promise<{ controles: Controles; invalidees: number }> {
  const def = definition(code);
  if (!def || def.type_sortie !== "texte") throw new ErreurPipeline("Seules les étapes d’analyse se corrigent à la main ; relancez les autres avec une précision.");
  const p = await chargerPipeline(supabase, programmeId);
  if (!p) throw new ErreurPipeline("Programme introuvable.");
  const etat = p.etapes.find((e) => e.code === code)!;
  if (!etat.sortie || !["termine", "obsolete"].includes(etat.statut)) throw new ErreurPipeline("Exécutez l’étape avant de la corriger.");

  const sortie = SortieTexteSchema.parse({
    synthese: valeur.synthese.trim(),
    points_cles: valeur.points_cles.map((s) => s.trim()).filter(Boolean),
    points_a_valider: valeur.points_a_valider.map((s) => s.trim()).filter(Boolean),
  });
  const controles = controlerSortie("texte", sortie, contexteControle(p.programme));
  await ecrireEtape(supabase, programmeId, def, { statut: "termine", sortie, controles, modifie_main: true });
  return { controles, invalidees: await invaliderSuite(supabase, programmeId, def.ordre) };
}

/** Garde telle quelle une étape « à relancer » (l'équipe juge que le changement amont ne la touche pas). */
export async function confirmerEtape(supabase: SupabaseClient, programmeId: string, code: string): Promise<void> {
  const def = definition(code);
  if (!def) throw new ErreurPipeline("Étape inconnue.");
  const { data, error } = await supabase
    .from("pipeline_etapes")
    .update({ statut: "termine" })
    .eq("programme_id", programmeId)
    .eq("etape", code)
    .eq("statut", "obsolete")
    .select("etape");
  if (error) throw new ErreurPipeline(error.message);
  if (!data?.length) throw new ErreurPipeline("Cette étape n’est pas à relancer.");
}

export const LONGUEUR_MIN_CONSIGNE = 20;

export async function enregistrerConsigne(
  supabase: SupabaseClient,
  code: string,
  c: { texte: string; usage: UsageModele; definitif: boolean },
): Promise<void> {
  if (!definition(code)) throw new ErreurPipeline("Étape inconnue.");
  const texte = c.texte.trim();
  if (texte.length < LONGUEUR_MIN_CONSIGNE) throw new ErreurPipeline(`La consigne doit faire au moins ${LONGUEUR_MIN_CONSIGNE} caractères.`);
  if (!["conception", "courant"].includes(c.usage)) throw new ErreurPipeline("Modèle inconnu.");
  const { error } = await supabase
    .from("pipeline_prompts")
    .upsert({ code, consigne: texte, usage_modele: c.usage, definitif: c.definitif }, { onConflict: "code" });
  if (error) throw new ErreurPipeline(`Enregistrement impossible : ${error.message}`);
}

/** Revient à la consigne brouillon livrée avec l'outil. */
export async function reinitialiserConsigne(supabase: SupabaseClient, code: string): Promise<void> {
  const { error } = await supabase.from("pipeline_prompts").delete().eq("code", code);
  if (error) throw new ErreurPipeline(error.message);
}
