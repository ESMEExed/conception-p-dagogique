/** Traitements possibles d'un cours déposé (importable côté navigateur). */
export const MODES_SOURCE = ["reprise", "etoffer", "notes"] as const;
export type ModeSource = (typeof MODES_SOURCE)[number];
export const LIBELLES_MODE: Record<ModeSource, string> = {
  reprise: "Mettre au format ESME",
  etoffer: "Mettre au format ESME et étoffer",
  notes: "Créer un vrai support à partir de mes notes",
};

