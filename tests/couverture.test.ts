import { describe, expect, it } from "vitest";
import { calculerCouverture, compterCouverture, correspondCouverture } from "@/lib/couverture";

const vide = { fiches: [], deroules: [], pipeline: [], livrables: [], fichiers: [] };

describe("couverture des livrables", () => {
  const c = calculerCouverture({
    fiches: [{ programme_id: "a" }, { programme_id: "b" }, { programme_id: "c" }],
    deroules: [{ programme_id: "a" }],
    pipeline: [{ programme_id: "c" }],
    livrables: [
      { programme_id: "a", type: "support", statut: "pret" },
      { programme_id: "a", type: "memo", statut: "en_redaction" },
      { programme_id: "b", type: "exercices", statut: "echec" },
      { programme_id: "b", type: "memo", statut: "pret" },
    ],
    fichiers: [{ programme_id: "b", rubrique: "support" }, { programme_id: "c", rubrique: "exercices" }, { programme_id: "d", rubrique: "deroule" }],
  });
  const presents = (id: string) => [...(c.presents.get(id) ?? [])].sort();

  it("toute formation qui a sa fiche a un déroulé ; un livrable prêt ou un fichier final compte", () => {
    expect(presents("a")).toEqual(["deroule", "fiche", "support"]);
    expect(presents("b")).toEqual(["deroule", "fiche", "memo", "support"]);
    expect(presents("c")).toEqual(["deroule", "exercices", "fiche"]);
    expect(presents("d")).toEqual(["deroule"]);
  });

  it("le déroulé est retravaillé s'il a été modifié, rédigé par la conception guidée ou déposé", () => {
    expect([...c.retravailles].sort()).toEqual(["a", "c", "d"]);
  });

  it("ignore les livrables en rédaction ou en échec", () => {
    expect(c.presents.get("a")!.has("memo")).toBe(false);
    expect(c.presents.get("b")!.has("exercices")).toBe(false);
  });

  it("filtre avec / sans / retravaillé / de départ, plusieurs filtres à la fois", () => {
    expect(correspondCouverture(c, "a", { deroule: "avec" })).toBe(true);
    expect(correspondCouverture(c, "a", { deroule: "retravaille" })).toBe(true);
    expect(correspondCouverture(c, "b", { deroule: "retravaille" })).toBe(false);
    expect(correspondCouverture(c, "b", { deroule: "depart", memo: "avec" })).toBe(true);
    expect(correspondCouverture(c, "a", { deroule: "depart" })).toBe(false);
    expect(correspondCouverture(c, "x", { fiche: "sans", deroule: "sans" })).toBe(true);
    expect(correspondCouverture(c, "x", {})).toBe(true);
  });

  it("compte les formations par livrable et les déroulés retravaillés", () => {
    expect(compterCouverture(["a", "b", "c", "x"], c)).toEqual({ fiche: 3, deroule: 3, support: 2, memo: 1, exercices: 1, deroules_retravailles: 2 });
    expect(compterCouverture([], calculerCouverture(vide))).toEqual({ fiche: 0, deroule: 0, support: 0, memo: 0, exercices: 0, deroules_retravailles: 0 });
  });
});
