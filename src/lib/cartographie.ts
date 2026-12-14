// Cartographie de l'offre par domaine : familles → sous-thématiques → formations.
// Croise le catalogue existant, les programmes en conception, les idées et les signaux de veille.

export type Famille = { code: string; libelle: string; couleur_bandeau: string; couleur_titre: string; ordre: number };
export type Thematique = { code: string; libelle: string; famille: string; ordre: number };
export type ElementCarte = {
  cle: string;
  type: "catalogue" | "programme" | "idee" | "veille";
  ref: string | null;
  titre: string;
  thematique: string | null;
  detail?: string; // durée, statut ou note
  lien?: string;
};
export type BlocCarte = { libelle: string; codes: string[]; elements: ElementCarte[] };
export type ColonneCarte = Famille & { blocs: BlocCarte[]; total: Record<ElementCarte["type"], number> };

/**
 * Regroupe les éléments par famille puis par sous-thématique (plusieurs préfixes de réf.
 * peuvent partager une sous-thématique : ENR, PV, SGRID, STK → « Smart grids – ENR »).
 * Un programme dont la réf. figure au catalogue n'est pas compté deux fois : la puce du catalogue y renvoie.
 * Le filtre par type s'applique après ce rapprochement.
 */
export function construireCarte(
  familles: Famille[],
  thematiques: Thematique[],
  elements: ElementCarte[],
  filtre?: ElementCarte["type"],
) {
  const refsCatalogue = new Set(elements.filter((e) => e.type === "catalogue").map((e) => e.ref));
  // Fiche du catalogue reprise dans Forge (import, réécriture) : la puce du catalogue mène au programme
  const liens = new Map(elements.filter((e) => e.type === "programme" && e.ref && e.lien).map((e) => [e.ref, e.lien]));
  const visibles = elements
    .filter((e) => !(e.type === "programme" && e.ref && refsCatalogue.has(e.ref)))
    .map((e) => (e.type === "catalogue" && !e.lien && liens.has(e.ref) ? { ...e, lien: liens.get(e.ref) } : e))
    .filter((e) => !filtre || e.type === filtre);
  const sansThematique = visibles.filter((e) => !e.thematique || !thematiques.some((t) => t.code === e.thematique));

  const colonnes: ColonneCarte[] = [...familles].sort((a, b) => a.ordre - b.ordre).map((f) => {
    const blocs: BlocCarte[] = [];
    for (const t of thematiques.filter((t) => t.famille === f.code).sort((a, b) => a.ordre - b.ordre)) {
      let bloc = blocs.find((b) => b.libelle === t.libelle);
      if (!bloc) blocs.push((bloc = { libelle: t.libelle, codes: [], elements: [] }));
      bloc.codes.push(t.code);
    }
    for (const b of blocs) {
      b.elements = visibles
        .filter((e) => e.thematique && b.codes.includes(e.thematique))
        .sort((x, y) => ordreType(x) - ordreType(y) || (x.ref ?? "~").localeCompare(y.ref ?? "~", "fr", { numeric: true }));
    }
    const tous = blocs.flatMap((b) => b.elements);
    const total = { catalogue: 0, programme: 0, idee: 0, veille: 0 };
    for (const e of tous) total[e.type]++;
    return { ...f, blocs, total };
  });
  return { colonnes, sansThematique };
}

const ordreType = (e: ElementCarte) => ({ catalogue: 0, programme: 1, idee: 2, veille: 3 })[e.type];
