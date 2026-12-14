// Note de pertinence : critères pondérés (total 100), utilisée par l'idéation (étape 5)

export type Critere = { code: string; libelle: string; poids: number };

/** Retourne un message d'erreur, ou null si la pondération est valide. */
export function validerPoids(poids: Record<string, number>): string | null {
  const valeurs = Object.values(poids);
  if (!valeurs.length) return "Aucun critère.";
  if (valeurs.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) return "Chaque poids est un entier entre 0 et 100.";
  const total = valeurs.reduce((s, v) => s + v, 0);
  if (total !== 100) return `La somme des poids doit faire 100 (actuellement ${total}).`;
  return null;
}

/** Score total à partir des notes par critère (chaque note est bornée à son poids). */
export function scoreTotal(notes: { poids: number; note: number }[]): number {
  const total = notes.reduce((s, n) => s + Math.min(Math.max(n.note, 0), n.poids), 0);
  return Math.round(total * 10) / 10;
}
