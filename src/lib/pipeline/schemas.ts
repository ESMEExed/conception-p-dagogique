import * as z from "zod/v4";

/**
 * Formats de sortie des étapes du pipeline. Ils servent de sortie structurée pour Claude et
 * de format de stockage (`pipeline_etapes.sortie`). Les contraintes de nombre (questions,
 * durées…) sont vérifiées après coup par `controles.ts`, avec des messages en français.
 */

export const SortieTexteSchema = z.object({
  synthese: z.string().describe("Analyse rédigée, en paragraphes courts et listes à puces (markdown léger : titres ###, listes -, **gras**)"),
  points_cles: z.array(z.string()).describe("3 à 6 points clés que les étapes suivantes doivent reprendre"),
  points_a_valider: z.array(z.string()).describe("Hypothèses ou choix que l'équipe doit confirmer ; liste vide s'il n'y en a pas"),
});
export type SortieTexte = z.infer<typeof SortieTexteSchema>;

export const LigneDerouleSchema = z.object({
  horaire: z.string().describe("Plage horaire, ex. « 09h00 - 09h45 » ; vide pour le bloc J-3"),
  duree_heures: z.number().describe("Durée en heures (0.25, 0.5, 0.75, 1…)"),
  objectif_general: z.string(),
  sous_objectifs: z.string().describe("Sous-objectifs opérationnels, un par ligne"),
  methodes: z.string().describe("Méthodes pédagogiques et activités associées : pour chaque activité, consigne exacte, données fournies, organisation, durée, production attendue"),
  contenus: z.string().describe("Notions réellement enseignées, une par ligne (définition, règle, méthode, exemple du métier, erreur fréquente) ; jamais un intitulé vague"),
  ressources: z.string().describe("Ressources pédagogiques et moyens techniques"),
  evaluation: z.string().describe("Modalité de suivi et d'évaluation"),
});
export type LigneDeroule = z.infer<typeof LigneDerouleSchema>;

export const TYPES_BLOC = ["avant", "module", "intersession", "apres"] as const;

export const BlocDerouleSchema = z.object({
  titre: z.string().describe("« JOUR J - 3 jours », « Jour 1 - Module 1 (1ère demi-journée) », « INTERSESSION »…"),
  type: z.enum(TYPES_BLOC),
  lignes: z.array(LigneDerouleSchema),
});
export type BlocDeroule = z.infer<typeof BlocDerouleSchema>;

export const DerouleSchema = z.object({
  objectif_strategique: z.string().describe("Objectif de la formation (stratégique), une phrase"),
  blocs: z.array(BlocDerouleSchema),
});
export type Deroule = z.infer<typeof DerouleSchema>;

export const NIVEAUX_BLOOM = ["memoriser", "comprendre", "appliquer", "analyser", "evaluer", "creer"] as const;
export type NiveauBloom = (typeof NIVEAUX_BLOOM)[number];
export const LIBELLES_BLOOM: Record<NiveauBloom, string> = {
  memoriser: "Mémoriser",
  comprendre: "Comprendre",
  appliquer: "Appliquer",
  analyser: "Analyser",
  evaluer: "Évaluer",
  creer: "Créer",
};

export const QuestionSchema = z.object({
  enonce: z.string(),
  choix: z.array(z.string()).describe("4 propositions"),
  bonne_reponse: z.number().int().describe("Position de la bonne réponse dans choix, à partir de 0"),
  objectif: z.number().int().describe("Numéro de l'objectif pédagogique visé dans la fiche (1, 2…), 0 pour un prérequis"),
  niveau_bloom: z.enum(NIVEAUX_BLOOM),
  explication: z.string().describe("Pourquoi la bonne réponse est la bonne, en une ou deux phrases"),
});
export type Question = z.infer<typeof QuestionSchema>;

export const QuizSchema = z.object({
  consigne: z.string().describe("Consigne affichée au participant avant le quiz"),
  questions: z.array(QuestionSchema),
});
export type Quiz = z.infer<typeof QuizSchema>;

export const SCHEMAS_SORTIE = {
  texte: SortieTexteSchema,
  deroule: DerouleSchema,
  quiz_positionnement: QuizSchema,
  quiz_acquis: QuizSchema,
} as const;
