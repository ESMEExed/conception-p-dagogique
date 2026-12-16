import * as z from "zod/v4";

/**
 * Contenu d'une fiche programme au format du catalogue ESME Executive Education 2027.
 * Ce schéma sert à la fois de sortie structurée pour Claude et de format de stockage
 * (une section par clé dans `programme_sections`).
 */
export const PointProgramme = z.object({
  label: z.string().describe("Libellé en gras avant les deux-points, ou chaîne vide s'il n'y en a pas"),
  texte: z.string(),
});

export const SequenceProgramme = z.object({
  titre: z.string().describe("Titre de séquence, en majuscules dans la fiche"),
  intro: z.string().describe("Paragraphe d'introduction de la séquence (1 à 3 phrases)"),
  points: z.array(PointProgramme),
});

export const FicheSchema = z.object({
  titre: z.string().describe("Titre à l'impératif, vouvoiement (ex. « Pilotez… »)"),
  thematique: z.string().describe("Code de sous-thématique du catalogue (IA, PROJ, ENR…)"),
  duree_jours: z.number().describe("0.5, 1, 2, 3…"),
  modalite: z.string().describe("Présentiel, Distanciel, ou « Distanciel ou présentiel »"),
  catalogue: z.enum(["socle", "niche"]),
  dispositifs: z.array(z.enum(["inter", "intra", "poei", "reconversion_vae"])),
  public_cible: z.string(),
  proposition: z
    .string()
    .optional()
    .describe("« Notre proposition pédagogique » : 2 à 4 phrases, la première est l'accroche (le bénéfice visé), puis la démarche. Facultatif."),
  objectif_general: z.string(),
  objectifs: z.array(z.string()).describe("Objectifs pédagogiques, verbes d'action, 3 à 5"),
  prerequis: z.array(z.string()),
  methodes: z.array(z.string()).describe("Modalités actives listées après « La formation repose sur une pédagogie active et expérientielle, combinant : »"),
  programme: z.array(SequenceProgramme),
  les_plus: z.array(z.string()),
  intervenants: z.string().optional().describe("Profil des intervenants (une phrase), sans nom propre. Facultatif."),
  suite_parcours: z
    .array(z.string())
    .optional()
    .describe("Formations ESME à suivre ensuite, avec leur réf. si elle existe (ex. « Concevoir et piloter des agents IA (IA 100X3) »). Facultatif."),
  plateau_technique: z.object({
    necessaire: z.boolean(),
    mention: z.string().describe("Si nécessaire : comment c'est réalisé (via partenaire / site employeur), sinon chaîne vide"),
  }),
  note_conception: z.string().describe("Pour l'équipe : choix faits, doublons évités, points à valider (non publié)"),
});

export type Fiche = z.infer<typeof FicheSchema>;
export type Sequence = z.infer<typeof SequenceProgramme>;

/** Sections éditables séparément (étape 3) et ordre d'affichage. */
export const SECTIONS = [
  "public_cible",
  "proposition",
  "objectif_general",
  "objectifs",
  "prerequis",
  "methodes",
  "programme",
  "les_plus",
  "intervenants",
  "suite_parcours",
  "plateau_technique",
  "note_conception",
] as const;
export type TypeSection = (typeof SECTIONS)[number];

/** Champs portés par la table `programmes` plutôt que par une section. */
export type EnTeteFiche = Pick<Fiche, "titre" | "thematique" | "duree_jours" | "modalite" | "catalogue" | "dispositifs">;

export function versSections(f: Fiche): { type: TypeSection; contenu: unknown; ordre: number }[] {
  // Rubriques facultatives absentes : enregistrées vides, pour rester éditables.
  return SECTIONS.map((type, ordre) => ({ type, contenu: { valeur: f[type] ?? (type === "suite_parcours" ? [] : "") }, ordre }));
}

export function depuisSections(
  entete: EnTeteFiche,
  sections: { type: string; contenu: unknown }[],
): Fiche {
  const valeurs = Object.fromEntries(
    sections.map((s) => [s.type, (s.contenu as { valeur?: unknown } | null)?.valeur]),
  );
  // Rubriques facultatives vides : absentes de la fiche, comme avant leur création.
  for (const cle of ["proposition", "intervenants", "suite_parcours"]) {
    const v = valeurs[cle];
    if (v === undefined || v === null || (typeof v === "string" && !v.trim()) || (Array.isArray(v) && !v.length)) delete valeurs[cle];
  }
  return FicheSchema.parse({ ...entete, ...valeurs });
}
