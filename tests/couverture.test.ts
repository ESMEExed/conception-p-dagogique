import { describe, expect, it } from "vitest";
import { calculerCouverture, compterCouverture, correspondCouverture } from "@/lib/couverture";

const vide = { fiches: [], deroules: [], pipeline: [], livrables: [], fichiers: [] };

describe("couverture des livrables", () => {
  const c = calculerCouverture({
    fiches: [{ programme_id: "a" }, { programme_id: "b" }],
    deroules: [{ programme_id: "a" }],
    pipeline: [{ programme_id: "c" }],
    livrables: [
      { programme_id: "a", type: "support", statut: "pret" },
      { programme_id: "a", type: "memo", statut: "en_redaction" },
      { programme_id: "b", type: "exercices", statut: "echec" },
      { programme_id: "b", type: "memo", statut: "pret" },
    ],
    fichiers: [{ programme_id: "b", rubrique: "support" }, { programme_id: "c", rubrique: "exercices" }],
  });

  it("compte un vrai déroulé (modifié ou conception guidée), un livrable prêt ou un fichier final", () => {
    expect([...c.get("a")!].sort()).toEqual(["deroule", "fiche", "support"]);
    expect([...c.get("b")!].sort()).toEqual(["fiche", "memo", "support"]);
    expect([...c.get("c")!].sort()).toEqual(["deroule", "exercices"]);
  });

  it("ignore les livrables en rédaction ou en échec", () => {
    expect(c.get("a")!.has("memo")).toBe(false);
    expect(c.get("b")!.has("exercices")).toBe(false);
  });

  it("filtre avec / sans, plusieurs filtres à la fois", () => {
    expect(correspondCouverture(c.get("a"), { deroule: "avec" })).toBe(true);
    expect(correspondCouverture(c.get("b"), { deroule: "avec" })).toBe(false);
    expect(correspondCouverture(c.get("b"), { deroule: "sans", memo: "avec" })).toBe(true);
    expect(correspondCouverture(undefined, { fiche: "sans" })).toBe(true);
    expect(correspondCouverture(undefined, {})).toBe(true);
  });

  it("compte les formations par livrable", () => {
    expect(compterCouverture(["a", "b", "c", "d"], c)).toEqual({ fiche: 2, deroule: 2, support: 2, memo: 1, exercices: 1 });
    expect(compterCouverture([], calculerCouverture(vide))).toEqual({ fiche: 0, deroule: 0, support: 0, memo: 0, exercices: 0 });
  });
});
