import { describe, it, expect } from "vitest";
import { construireCarte, type ElementCarte } from "@/lib/cartographie";

const familles = [
  { code: "NUMERIQUE", libelle: "Numérique", couleur_bandeau: "#6A2B62", couleur_titre: "#FFF", ordre: 3 },
  { code: "ENERGIES", libelle: "Énergies", couleur_bandeau: "#3D276E", couleur_titre: "#FFF", ordre: 1 },
];
const thematiques = [
  { code: "ENR", libelle: "Smart grids – ENR", famille: "ENERGIES", ordre: 1 },
  { code: "PV", libelle: "Smart grids – ENR", famille: "ENERGIES", ordre: 2 },
  { code: "IA", libelle: "Intelligence artificielle", famille: "NUMERIQUE", ordre: 20 },
  { code: "CYB", libelle: "Cybersécurité", famille: "NUMERIQUE", ordre: 21 },
];
const el = (o: Partial<ElementCarte>): ElementCarte => ({ cle: Math.random().toString(), type: "catalogue", ref: null, titre: "t", thematique: null, ...o });

describe("cartographie par domaine", () => {
  const { colonnes, sansThematique } = construireCarte(familles, thematiques, [
    el({ ref: "PV 100", thematique: "PV" }),
    el({ ref: "ENR 100", thematique: "ENR" }),
    el({ type: "programme", ref: "IA 430", thematique: "IA" }),
    el({ type: "programme", ref: "IA 100", thematique: "IA", lien: "/programmes/p-ia100" }), // importé, déjà au catalogue
    el({ ref: "IA 100", thematique: "IA" }),
    el({ type: "idee", thematique: "IA" }),
    el({ type: "idee", thematique: null }),
  ]);

  it("ordonne les familles selon le catalogue", () => {
    expect(colonnes.map((c) => c.code)).toEqual(["ENERGIES", "NUMERIQUE"]);
  });
  it("regroupe les préfixes qui partagent une sous-thématique", () => {
    expect(colonnes[0].blocs).toHaveLength(1);
    expect(colonnes[0].blocs[0].elements.map((e) => e.ref)).toEqual(["ENR 100", "PV 100"]);
  });
  it("ne compte pas deux fois un programme déjà au catalogue", () => {
    expect(colonnes[1].total).toEqual({ catalogue: 1, programme: 1, idee: 1, veille: 0 });
  });
  it("fait pointer la fiche du catalogue vers le programme qui la reprend", () => {
    const ia = colonnes[1].blocs.find((b) => b.libelle === "Intelligence artificielle")!;
    expect(ia.elements.find((e) => e.ref === "IA 100")).toMatchObject({ type: "catalogue", lien: "/programmes/p-ia100" });
  });
  it("garde ce lien quand on n'affiche que le catalogue", () => {
    const seul = construireCarte(familles, thematiques, [
      el({ ref: "IA 100", thematique: "IA" }),
      el({ type: "programme", ref: "IA 100", thematique: "IA", lien: "/programmes/p-ia100" }),
      el({ type: "programme", ref: "IA 430", thematique: "IA" }),
    ], "catalogue");
    const elements = seul.colonnes.flatMap((c) => c.blocs.flatMap((b) => b.elements));
    expect(elements).toEqual([expect.objectContaining({ type: "catalogue", lien: "/programmes/p-ia100" })]);
  });
  it("garde les sous-thématiques vides (zones à explorer)", () => {
    expect(colonnes[1].blocs.find((b) => b.libelle === "Cybersécurité")?.elements).toEqual([]);
  });
  it("isole les éléments sans thématique", () => {
    expect(sansThematique).toHaveLength(1);
  });
});
