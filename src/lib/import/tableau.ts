/**
 * Tableaux (Excel, CSV) : détection de la ligne d'en-têtes, lignes de données,
 * et correspondance proposée entre colonnes du fichier et champs ESME Forge.
 */
export type Cellule = string | number | boolean | Date | null | undefined;

export const CIBLES = {
  ref: "Référence",
  titre: "Titre",
  thematique: "Thématique",
  sous_thematique: "Sous-thématique (libellé)",
  duree: "Durée (jours)",
  duree_heures: "Durée (heures)",
  modalite: "Modalité",
  catalogue: "Catalogue (socle / niche)",
  dispositifs: "Dispositifs",
  public_cible: "Public cible",
  objectif_general: "Objectif général",
  objectifs: "Objectifs pédagogiques",
  prerequis: "Prérequis",
  methodes: "Méthodes",
  programme: "Programme",
  les_plus: "Les +",
  proposition: "Notre proposition pédagogique",
  intervenants: "Intervenants",
  suite_parcours: "Suite de parcours",
  note_conception: "Note de conception (interne)",
} as const;
export type Cible = keyof typeof CIBLES;
export type Correspondances = Record<string, Cible | "">;

export const normaliser = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();

export function texteCellule(c: Cellule): string {
  if (c === null || c === undefined) return "";
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).trim();
}

/**
 * La ligne d'en-têtes est, parmi les 15 premières, celle qui compte le plus de cellules
 * textuelles non vides (les titres de feuille n'occupent qu'une cellule).
 */
export function ligneEntetes(donnees: Cellule[][]): number {
  let meilleure = 0;
  let max = -1;
  donnees.slice(0, 15).forEach((ligne, i) => {
    const n = ligne.filter((c) => typeof c === "string" && c.trim() && !/^\d+([.,]\d+)?$/.test(c.trim())).length;
    if (n > max) {
      max = n;
      meilleure = i;
    }
  });
  return meilleure;
}

export type Tableau = { colonnes: string[]; lignes: { numero: number; valeurs: Record<string, string> }[] };

/** Lignes de données sous l'en-tête ; les lignes vides sont écartées, les numéros suivent le fichier. */
export function versTableau(donnees: Cellule[][], entete = ligneEntetes(donnees)): Tableau {
  const brutes = (donnees[entete] ?? []).map((c, i) => texteCellule(c) || `Colonne ${i + 1}`);
  // Colonnes homonymes : on les distingue pour ne rien perdre
  const colonnes = brutes.map((c, i) => (brutes.indexOf(c) === i ? c : `${c} (${i + 1})`));
  const lignes = donnees
    .slice(entete + 1)
    .map((ligne, i) => ({
      numero: entete + i + 2,
      valeurs: Object.fromEntries(colonnes.map((col, j) => [col, texteCellule(ligne[j])])),
    }))
    .filter((l) => Object.values(l.valeurs).some(Boolean));
  return { colonnes, lignes };
}

const SYNONYMES: [Cible, RegExp][] = [
  ["ref", /^(ref|reference|code)\b/],
  ["titre", /^(titre|intitule|formation|nom de la formation|libelle)\b/],
  ["sous_thematique", /^sous[- ]thematique/],
  ["thematique", /^(thematique|theme)\b/],
  ["duree_heures", /^(duree|volume)( horaire)? ?\(?h(eures)?\)?$|^(nb |nombre d')?heures$/],
  ["duree", /^duree( \(?j(ours)?\)?)?$|^(nb |nombre de )?jours$/],
  ["modalite", /^(modalite|format)s?\b(?! conseille)/],
  ["catalogue", /^catalogue$/],
  ["dispositifs", /^dispositifs?$/],
  ["public_cible", /^(public|cible|qui on forme|participants)/],
  ["objectif_general", /^objectif( general)?$/],
  ["objectifs", /^objectifs( pedagogiques)?$/],
  ["prerequis", /^pre-?requis/],
  ["methodes", /^methodes?/],
  ["programme", /^(programme|contenu|deroule)s?$/],
  ["les_plus", /^(les \+|les plus|points forts|atouts)/],
  ["note_conception", /pourquoi|pertinen|commentaire|remarque|evolution|ce qui change|notes?$/],
];

/** Correspondance proposée ; chaque champ n'est proposé qu'une fois, sauf la note (qui cumule). */
export function suggererCorrespondances(colonnes: string[]): Correspondances {
  const prises = new Set<Cible>();
  return Object.fromEntries(
    colonnes.map((col) => {
      const n = normaliser(col);
      const trouve = SYNONYMES.find(([cible, motif]) => motif.test(n) && (cible === "note_conception" || !prises.has(cible)));
      if (trouve) prises.add(trouve[0]);
      return [col, trouve?.[0] ?? ""];
    }),
  );
}
