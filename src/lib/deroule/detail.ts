import * as z from "zod/v4";
import type { Deroule, LigneDeroule } from "@/lib/pipeline/schemas";

/**
 * « Détailler le déroulé » : l'IA réécrit le texte de chaque séquence (sous-objectifs, méthodes,
 * contenus, ressources, évaluation) en restant dans la structure existante. Les horaires, les
 * durées, les objectifs généraux et l'ordre des séquences ne changent jamais : seuls les champs
 * de texte rendus non vides sont repris. Fonctions pures, testées.
 */

export const DetailSequenceIA = z.object({
  numero: z.number().int().describe("Numéro de la séquence dans le bloc (1, 2…), tel qu'indiqué dans la demande"),
  sous_objectifs: z.string().describe("2 à 4 sous-objectifs opérationnels, un par ligne, chacun commençant par un verbe d'action observable"),
  methodes: z.string().describe("Déroulement concret : apport (ce qui est expliqué et comment), puis l'activité avec sa consigne exacte, les données ou documents fournis, l'organisation (seul, binôme, sous-groupe), la durée et la production attendue, puis la correction"),
  contenus: z.string().describe("Les notions réellement enseignées, une par ligne : définition, règle, méthode ou étapes, exemple du métier, erreur fréquente. Vocabulaire précis du domaine, pas d'intitulé vague"),
  ressources: z.string().describe("Ressources et moyens techniques, un par ligne"),
  evaluation: z.string().describe("Modalité de suivi et d'évaluation précise : ce qui est observé ou corrigé, et le critère de réussite"),
});
export type DetailSequenceIA = z.infer<typeof DetailSequenceIA>;

export const DetailBlocIA = z.object({ sequences: z.array(DetailSequenceIA) });
export type DetailBlocIA = z.infer<typeof DetailBlocIA>;

const CHAMPS = ["sous_objectifs", "methodes", "contenus", "ressources", "evaluation"] as const;

const PAUSE = /^\s*(pause|d[ée]jeuner|repas)\b/i;
/** Une pause reste telle quelle. */
export const estPauseDeroule = (l: LigneDeroule) => PAUSE.test(l.objectif_general);

/** Les blocs qui ont au moins une séquence à détailler (hors pauses), dans l'ordre. */
export function blocsADetailler(d: Deroule): number[] {
  return d.blocs.flatMap((b, i) => (b.lignes.some((l) => !estPauseDeroule(l)) ? [i] : []));
}

/**
 * Reprend le texte détaillé d'un bloc dans une copie du déroulé. Une séquence inconnue est
 * ignorée ; un champ vide garde l'ancien texte ; horaire, durée et objectif général ne bougent pas.
 * Renvoie la copie et le nombre de séquences effectivement détaillées.
 */
export function fusionnerDetail(d: Deroule, bloc: number, sortie: DetailBlocIA): { deroule: Deroule; detaillees: number } {
  const copie: Deroule = structuredClone(d);
  const b = copie.blocs[bloc];
  if (!b) return { deroule: copie, detaillees: 0 };
  let detaillees = 0;
  for (const s of sortie.sequences) {
    const l = b.lignes[s.numero - 1];
    if (!l || estPauseDeroule(l)) continue;
    let change = false;
    for (const c of CHAMPS) {
      const t = s[c].trim();
      if (t && t !== l[c]) {
        l[c] = t;
        change = true;
      }
    }
    if (change) detaillees += 1;
  }
  return { deroule: copie, detaillees };
}
