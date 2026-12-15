import * as z from "zod/v4";
import type { Critere } from "@/lib/scoring";
import { ENJEUX, SECTEURS } from "./referentiel";
import { noteSurPoids, sansArgentPublic, verifierIdee, type IdeeSaisie, type Verdict } from "./regles";
import type { NoteCritere } from "./idees";

/** Sortie structurée demandée au modèle pour l'idéation. */
export const IdeesGenereesSchema = z.object({
  idees: z.array(
    z.object({
      titre: z.string().describe("Intitulé de travail de la formation, court et concret"),
      description: z.string().describe("2 à 4 phrases : besoin, contenu envisagé, résultat pour le participant"),
      objectif: z.string().describe("Objectif de la formation en 1 à 2 phrases : ce que le participant saura faire et ce que l'entreprise y gagne"),
      enjeu: z.enum(ENJEUX),
      secteur: z.enum(SECTEURS),
      thematique: z.string().describe("Code de sous-thématique du catalogue (IA, PROJ, ENR…)"),
      catalogue: z.enum(["socle", "niche"]),
      public_cible: z.string(),
      dispositifs: z.array(z.enum(["inter", "intra", "poei", "reconversion_vae"])),
      duree_indicative: z.string().describe("Ex. « 2 jours », « ½ journée »"),
      arguments: z
        .array(
          z.object({
            texte: z.string(),
            sources: z.array(z.string()).describe("Repères des notes qui fondent l'argument (N1, N2…) ; vide si l'argument vient des notes de terrain ou du catalogue"),
          }),
        )
        .describe("3 à 5 arguments"),
      risques: z.array(z.string()).describe("Risques et points de vigilance, 1 à 4"),
      plateau_technique: z.boolean().describe("Vrai si la formation suppose de manipuler des équipements"),
      notes: z
        .array(
          z.object({
            critere: z.string().describe("Code du critère"),
            note_sur_10: z.number().describe("De 0 à 10, une décimale possible"),
            justification: z.string().describe("Une phrase qui justifie la note"),
          }),
        )
        .describe("Une note par critère, dans l'ordre des critères"),
    }),
  ),
});
export type IdeesGenerees = z.infer<typeof IdeesGenereesSchema>;

export type IdeeProposee = { saisie: IdeeSaisie; scores: NoteCritere[]; verdict: Verdict; noteIds: string[] };

/**
 * Post-traitement déterministe de la sortie du modèle : repères de notes → identifiants,
 * notes sur 10 → notes sur le poids actuel, thématique vérifiée, phrases proscrites retirées,
 * puis règles ESME (exclusion, plateau). Testé sans appel à l'API.
 */
export function traiterIdeesGenerees(
  sortie: IdeesGenerees,
  ctx: { reperes: Map<string, string>; criteres: Critere[]; thematiques: string[] },
): IdeeProposee[] {
  return sortie.idees.map((g) => {
    const argumentsRelies = sansArgentPublic(g.arguments).slice(0, 5).map((a) => ({
      texte: a.texte.trim(),
      note_ids: [...new Set(a.sources.map((s) => ctx.reperes.get(s.trim().toUpperCase())).filter((x): x is string => Boolean(x)))],
    }));
    const saisie: IdeeSaisie = {
      titre: g.titre.trim().replace(/\.$/, ""),
      description: sansArgentPublic(g.description.split(/(?<=[.!?])\s+/)).join(" ").trim(),
      objectif: sansArgentPublic(g.objectif.split(/(?<=[.!?])\s+/)).join(" ").trim(),
      enjeu: g.enjeu,
      secteur: g.secteur,
      thematique: ctx.thematiques.includes(g.thematique) ? g.thematique : null,
      catalogue: g.catalogue,
      public_cible: g.public_cible.trim(),
      dispositifs: [...new Set(g.dispositifs)],
      duree_indicative: g.duree_indicative.trim(),
      arguments: argumentsRelies,
      risques: sansArgentPublic(g.risques).map((r) => r.trim()).filter(Boolean),
      plateau: g.plateau_technique,
    };
    const scores: NoteCritere[] = ctx.criteres.map((c) => {
      const n = g.notes.find((x) => x.critere === c.code);
      return { critere: c.code, note: n ? noteSurPoids(n.note_sur_10, c.poids) : 0, justification: n?.justification.trim() ?? "Non évalué par le modèle." };
    });
    return { saisie, scores, verdict: verifierIdee(saisie), noteIds: [...new Set(argumentsRelies.flatMap((a) => a.note_ids))] };
  });
}
