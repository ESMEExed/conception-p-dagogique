import * as z from "zod/v4";

/**
 * Livrables pédagogiques générés pour une formation : support de cours (présentation
 * PowerPoint au format ESME), fiche mémo et exercices. Ils sont rédigés partie par partie
 * (une partie = un module du déroulé) ; ces formats servent de sortie structurée pour Claude
 * et de format de stockage (`programme_livrables.parties`).
 */

export const TYPES_LIVRABLE = ["support", "memo", "exercices"] as const;
export type TypeLivrable = (typeof TYPES_LIVRABLE)[number];

export const LIBELLES_LIVRABLE: Record<TypeLivrable, string> = {
  support: "Présentation PowerPoint",
  memo: "Fiche mémo",
  exercices: "Exercices",
};

// ---------- Support de cours ----------

export const TYPES_DIAPO = ["contenu", "etapes", "comparaison", "exemple", "chiffres", "activite", "synthese"] as const;

export const DiapoSchema = z.object({
  type: z.enum(TYPES_DIAPO).describe(
    "contenu : notion expliquée en points ; etapes : démarche ou processus en 3 à 5 étapes ; comparaison : deux colonnes (avant/après, à faire/à éviter…) ; exemple : cas concret ou situation de terrain ; chiffres : 2 à 4 repères chiffrés sourcés ou ordres de grandeur prudents ; activite : consigne d'une activité des participants ; synthese : à retenir en fin de séquence",
  ),
  titre: z.string().describe("Titre court et explicite (8 mots au plus), qui dit le message de la diapositive"),
  points: z.array(z.string()).describe(
    "Contenu affiché : 3 à 6 points courts (15 mots au plus chacun). etapes : une étape par point, « Libellé : explication ». comparaison : la colonne de gauche. chiffres : « Valeur | légende ». activite : la consigne en étapes.",
  ),
  colonne_droite: z.array(z.string()).describe("comparaison seulement : la colonne de droite ; sinon liste vide"),
  intitules_colonnes: z.array(z.string()).describe("comparaison seulement : les deux intitulés de colonnes ; sinon liste vide"),
  a_retenir: z.string().describe("Message clé à encadrer en bas de diapositive (une phrase), ou chaîne vide"),
  duree_minutes: z.number().describe("activite seulement : durée de l'activité en minutes ; sinon 0"),
  notes: z.string().describe("Notes du formateur (60 à 150 mots) : ce qu'il dit, l'exemple à donner, la question à poser, la transition"),
});
export type Diapo = z.infer<typeof DiapoSchema>;

export const PartieSupportSchema = z.object({
  titre: z.string().describe("Titre du module"),
  objectifs: z.array(z.string()).describe("Objectifs du module, 2 à 4, verbes d'action"),
  diapositives: z.array(DiapoSchema),
});
export type PartieSupport = z.infer<typeof PartieSupportSchema>;

// ---------- Fiche mémo ----------

export const MemoSchema = z.object({
  titre: z.string().describe("Titre de la fiche mémo"),
  accroche: z.string().describe("Une phrase : ce que la fiche aide à faire au poste de travail"),
  rubriques: z.array(z.object({
    titre: z.string(),
    points: z.array(z.string()).describe("2 à 5 points très courts et opérationnels"),
  })).describe("4 à 6 rubriques, une par grande notion de la formation"),
  methode: z.array(z.string()).describe("La démarche ou méthode clé en 3 à 6 étapes, « Étape : explication »"),
  pieges: z.array(z.string()).describe("3 à 5 erreurs fréquentes à éviter"),
  glossaire: z.array(z.object({ terme: z.string(), definition: z.string() })).describe("5 à 10 termes clés, définition en une phrase"),
  des_demain: z.array(z.string()).describe("3 à 5 actions à mettre en œuvre dès le retour au poste"),
});
export type Memo = z.infer<typeof MemoSchema>;

// ---------- Exercices ----------

export const ExerciceSchema = z.object({
  titre: z.string(),
  type: z.string().describe("Étude de cas, mise en situation, atelier, exercice d'application, quiz réflexif…"),
  objectif: z.string().describe("Objectif pédagogique visé (verbe d'action)"),
  duree_minutes: z.number(),
  organisation: z.string().describe("Seul, binôme, sous-groupes de 3 à 4…"),
  contexte: z.string().describe("Situation professionnelle réaliste, avec les données nécessaires pour travailler (chiffres, extraits, documents décrits)"),
  consignes: z.array(z.string()).describe("Consignes numérotées pour les participants"),
  production: z.string().describe("Production attendue des participants"),
  corrige: z.array(z.string()).describe("Éléments de corrigé détaillés pour le formateur"),
  criteres: z.array(z.string()).describe("Critères de réussite observables"),
  variantes: z.string().describe("Variante pour un groupe avancé ou en difficulté (une ou deux phrases)"),
});
export type Exercice = z.infer<typeof ExerciceSchema>;

export const PartieExercicesSchema = z.object({
  titre: z.string().describe("Titre du module"),
  exercices: z.array(ExerciceSchema),
});
export type PartieExercices = z.infer<typeof PartieExercicesSchema>;

export const SCHEMAS_PARTIE = { support: PartieSupportSchema, memo: MemoSchema, exercices: PartieExercicesSchema } as const;
export type Partie = PartieSupport | Memo | PartieExercices;

// ---------- Plan : une partie par module du déroulé ----------

export type PartiePlan = {
  titre: string;
  duree_heures: number;
  objectifs: string[];
  contenus: string[];
  methodes: string[];
  /** Nombre visé de diapositives (support) ou d'exercices (exercices) */
  cible: number;
};

/**
 * Densité du support : environ 9 diapositives par heure de formation (activités comprises),
 * entre 12 et 40 par module, pour qu'il soit aussi complet que la durée le permet.
 */
export const DIAPOS_PAR_HEURE = 9;
export const ciblesDiapos = (heures: number) => Math.max(12, Math.min(40, Math.round(heures * DIAPOS_PAR_HEURE)));
/** Environ un exercice par heure, au moins 2 par module. */
export const ciblesExercices = (heures: number) => Math.max(2, Math.min(6, Math.round(heures)));
