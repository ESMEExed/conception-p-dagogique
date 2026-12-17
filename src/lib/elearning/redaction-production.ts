import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerEcransProduits, chargerElearning, ErreurElearning, type Generation } from "./donnees";
import { genresPour, retenirActivites, type Activite } from "./activites";
import type { Storyboard } from "./storyboard";
import type { EcranAProduire } from "./prompts";
import { sourceStoryboard } from "./redaction-storyboard";
import type { SourceStoryboard } from "./ia";

export type AppelActivites = (s: SourceStoryboard, scenario: Storyboard, n: number, ecrans: EcranAProduire[], modele: string) => Promise<{ activites: { ordre: number; activite: Activite }[]; modele: string }>;

/**
 * Produit les activités jouables module par module (`generation.file` : modules qui restent).
 * Un écran dont l'activité a été corrigée à la main n'est jamais remplacé. S'arrête quand le
 * budget de temps est dépassé (`reste`), quand la file est vide, en cas d'échec, ou si la
 * tâche a été relancée entre-temps.
 */
export async function poursuivreProduction(
  supabase: SupabaseClient,
  id: string,
  lancement: string,
  o: { modele: string; budgetMs: number; appel: AppelActivites; messageErreur: (e: unknown) => string; source?: typeof sourceStoryboard },
): Promise<{ reste: boolean }> {
  const t0 = Date.now();
  while (Date.now() - t0 < o.budgetMs) {
    const c = await chargerElearning(supabase, id);
    const g = c?.e.generation;
    if (!c || !g || g.tache !== "production" || g.statut !== "en_cours" || g.debut !== lancement) return { reste: false };
    const ecrire = (generation: Generation) => supabase.from("elearnings").update({ generation }).eq("id", id);
    const file = g.file ?? [];
    try {
      const n = file[0];
      if (n !== undefined) {
        const tous = (await chargerEcransProduits(supabase, id)).filter((e) => e.module === n);
        const aFaire = tous.filter((e) => !e.activite_modifiee);
        if (aFaire.length) {
          const s = await (o.source ?? sourceStoryboard)(supabase, c.e, c.lignes);
          const ecrans: EcranAProduire[] = aFaire.map((e) => ({
            ordre: e.ordre, titre: e.contenu.titre, mouvement: e.contenu.mouvement, intention: e.contenu.intention,
            type_activite: e.contenu.type_activite, genres: genresPour(e.contenu.type_activite), contenu: e.contenu.contenu,
            reponses: e.contenu.reponses, evaluation: e.contenu.evaluation, branchements: e.contenu.branchements, medias: e.contenu.medias,
          }));
          const r = await o.appel(s, c.e.storyboard, n, ecrans, o.modele);
          const { retenues } = retenirActivites(tous.map((e) => ({ ordre: e.ordre, type_activite: e.contenu.type_activite, activite_modifiee: e.activite_modifiee })), r.activites);
          if (!retenues.length) throw new ErreurElearning(`Aucune activité utilisable pour le module ${n}.`);
          for (const a of retenues) {
            const ecran = tous.find((e) => e.ordre === a.ordre)!;
            const { error } = await supabase.from("elearning_ecrans").update({ activite: a.activite }).eq("id", ecran.id).eq("activite_modifiee", false);
            if (error) throw new ErreurElearning(error.message);
          }
        }
      }
      const reste = file.slice(1);
      const fin = new Date().toISOString();
      const total = g.total ?? file.length;
      if (!reste.length) {
        await ecrire({ ...g, file: [], statut: "pret", maj: fin, fin, message: undefined });
        return { reste: false };
      }
      await ecrire({ ...g, file: reste, maj: fin, message: `Activités du module ${total - reste.length} sur ${total} produites…` });
    } catch (e) {
      console.error("Production e-learning :", e);
      await ecrire({ ...g, statut: "echec", message: o.messageErreur(e).slice(0, 500), fin: new Date().toISOString() });
      return { reste: false };
    }
  }
  return { reste: true };
}
