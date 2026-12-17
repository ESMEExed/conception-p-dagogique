import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ErreurElearning, type Generation } from "./donnees";
import { chargerControle } from "./controle";
import type { SourceStoryboard } from "./ia";
import { messageRelecture, verifierRelecture, type RelectureIA } from "./relecture";
import { sourceStoryboard } from "./redaction-storyboard";
import { identifiantEcran } from "./storyboard";

export type AppelRelecture = (s: SourceStoryboard, message: string, modele: string) => Promise<{ relecture: RelectureIA; modele: string }>;

/**
 * Relit le module (un seul appel) et enregistre le résultat. Ne fait rien si la tâche a été
 * relancée entre-temps ; en cas d'échec, la tâche passe « échec » avec son message.
 */
export async function executerRelecture(
  supabase: SupabaseClient,
  id: string,
  lancement: string,
  o: { modele: string; nom: string; appel: AppelRelecture; messageErreur: (e: unknown) => string; source?: typeof sourceStoryboard },
): Promise<void> {
  const d = await chargerControle(supabase, id);
  const g = d?.e.generation;
  if (!d || !g || g.tache !== "relecture" || g.statut !== "en_cours" || g.debut !== lancement) return;
  const ecrire = (patch: Record<string, unknown>) => supabase.from("elearnings").update(patch).eq("id", id);
  try {
    const s = await (o.source ?? sourceStoryboard)(supabase, d.e, d.lignes);
    const message = messageRelecture({ objectifs: d.e.objectifs, storyboard: d.e.storyboard, ecrans: d.ecrans, cours: d.cours, controles: d.controles });
    const r = await o.appel(s, message, o.modele);
    const relecture = { ...verifierRelecture(r.relecture, d.ecrans.map(identifiantEcran)), modele: r.modele, le: new Date().toISOString(), par: o.nom };
    const fin = new Date().toISOString();
    const { error } = await ecrire({ relecture, generation: { ...g, statut: "pret", maj: fin, fin, message: undefined } satisfies Generation });
    if (error) throw new ErreurElearning(error.message);
  } catch (e) {
    console.error("Relecture e-learning :", e);
    await ecrire({ generation: { ...g, statut: "echec", message: o.messageErreur(e).slice(0, 500), fin: new Date().toISOString() } satisfies Generation });
  }
}
