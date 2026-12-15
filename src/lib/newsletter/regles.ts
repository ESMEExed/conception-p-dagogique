// Newsletter trimestrielle des formateurs : règles pures, testées sans base ni API.
import * as z from "zod/v4";
import { sansArgentPublic } from "@/lib/idees/regles";

export const NB_QUESTIONS = { min: 5, max: 10 } as const;
export const NB_CHOIX = { min: 3, max: 4 } as const;

/** Sortie structurée demandée au modèle. */
export const NewsletterGenereeSchema = z.object({
  titre: z.string().describe("Titre du numéro, court, avec le trimestre (ex. « La lettre des formateurs – printemps 2027 »)"),
  edito: z.string().describe("Édito de 3 à 5 phrases : ce qui a marqué le trimestre pour les formateurs"),
  rubriques: z
    .array(
      z.object({
        titre: z.string().describe("Titre de la rubrique (ex. « Réglementation de vos secteurs »)"),
        texte: z.string().describe("4 à 8 phrases utiles aux formateurs : le fait, ce qu'il change pour les stagiaires, comment l'intégrer en formation"),
        sources: z.array(z.string()).describe("Repères des notes de veille utilisées (N1, N2…), au moins un"),
      }),
    )
    .describe("3 à 6 rubriques"),
  quiz: z
    .array(
      z.object({
        question: z.string().describe("Question qui vérifie la lecture d'une rubrique"),
        choix: z.array(z.string()).describe("3 ou 4 réponses possibles"),
        bonne: z.number().int().describe("Indice de la bonne réponse dans choix, à partir de 0"),
        explication: z.string().describe("Une phrase qui explique la bonne réponse, affichée après le quiz"),
      }),
    )
    .describe("5 à 10 questions à choix unique, chacune portant sur le contenu de la newsletter"),
});
export type NewsletterGeneree = z.infer<typeof NewsletterGenereeSchema>;

export type Source = { url: string; titre: string };
export type Rubrique = { titre: string; texte: string; sources: Source[] };
export type Question = { question: string; choix: string[] };
export type Corrige = { bonne: number; explication: string };

export type NewsletterPreparee = {
  titre: string;
  edito: string;
  rubriques: Rubrique[];
  quiz: Question[];
  corrige: Corrige[];
  /** Éléments écartés par les règles, pour information. */
  ecarts: string[];
};

const phrases = (t: string) => t.split(/(?<=[.!?])\s+/);
const nettoyer = (t: string) => sansArgentPublic(phrases(t.trim())).join(" ").trim();

/**
 * Post-traitement déterministe : repères → sources réelles de la veille, rubrique sans
 * source écartée (pas de fait non sourcé), phrases « argent public » retirées, questions
 * mal formées écartées. Le corrigé est séparé des questions.
 */
export function traiterNewsletterGeneree(sortie: NewsletterGeneree, reperes: Map<string, Source[]>): NewsletterPreparee {
  const ecarts: string[] = [];

  const rubriques: Rubrique[] = [];
  for (const r of sortie.rubriques) {
    const vues = new Set<string>();
    const sources = r.sources
      .flatMap((s) => reperes.get(s.trim().toUpperCase()) ?? [])
      .filter((s) => (vues.has(s.url) ? false : (vues.add(s.url), true)));
    if (!sources.length) {
      ecarts.push(`Rubrique « ${r.titre.trim()} » écartée : aucune source de veille.`);
      continue;
    }
    const texte = nettoyer(r.texte);
    if (!texte) continue;
    rubriques.push({ titre: r.titre.trim(), texte, sources });
  }

  const quiz: Question[] = [];
  const corrige: Corrige[] = [];
  for (const q of sortie.quiz) {
    const choix = q.choix.map((c) => c.trim()).filter(Boolean);
    const valide =
      q.question.trim() &&
      choix.length >= NB_CHOIX.min && choix.length <= NB_CHOIX.max &&
      new Set(choix).size === choix.length &&
      Number.isInteger(q.bonne) && q.bonne >= 0 && q.bonne < choix.length;
    if (!valide) {
      ecarts.push(`Question écartée (mal formée) : « ${q.question.trim().slice(0, 80)} ».`);
      continue;
    }
    if (quiz.length >= NB_QUESTIONS.max) break;
    quiz.push({ question: q.question.trim(), choix });
    corrige.push({ bonne: q.bonne, explication: nettoyer(q.explication) });
  }

  return { titre: sortie.titre.trim(), edito: nettoyer(sortie.edito), rubriques, quiz, corrige, ecarts };
}

/** Score d'un quiz (même calcul que la fonction repondre_quiz de la base). */
export function noterQuiz(reponses: number[], corrige: Corrige[]): { score: number; total: number } {
  return { score: corrige.filter((c, i) => reponses[i] === c.bonne).length, total: corrige.length };
}

/** Trimestre écoulé avant une date : du premier jour il y a trois mois à la veille. */
export function periodeTrimestre(ref: Date): { debut: string; fin: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const fin = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate() - 1));
  const debut = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - 3, ref.getUTCDate()));
  return { debut: iso(debut), fin: iso(fin) };
}

/** Une newsletter ne se publie qu'avec au moins une rubrique et le nombre minimal de questions. */
export function erreursPublication(n: { rubriques: unknown[]; quiz: unknown[] }): string[] {
  const e: string[] = [];
  if (!n.rubriques.length) e.push("Ajoutez au moins une rubrique.");
  if (n.quiz.length < NB_QUESTIONS.min) e.push(`Le quiz doit compter au moins ${NB_QUESTIONS.min} questions.`);
  return e;
}
