import { describe, it, expect } from "vitest";
import { validerPoids, scoreTotal } from "@/lib/scoring";
import { NAVIGATION, peutVoir } from "@/lib/roles";

describe("pondération de la note de pertinence", () => {
  it("accepte la pondération par défaut (20/20/15/15/15/15)", () => {
    expect(validerPoids({ a: 20, b: 20, c: 15, d: 15, e: 15, f: 15 })).toBeNull();
  });
  it("refuse une somme différente de 100", () => {
    expect(validerPoids({ a: 50, b: 40 })).toMatch(/100 \(actuellement 90\)/);
  });
  it("refuse les poids négatifs ou décimaux", () => {
    expect(validerPoids({ a: -10, b: 110 })).toMatch(/entier/);
    expect(validerPoids({ a: 50.5, b: 49.5 })).toMatch(/entier/);
  });
  it("le score total borne chaque note à son poids", () => {
    expect(scoreTotal([{ poids: 20, note: 25 }, { poids: 15, note: 10 }, { poids: 15, note: -3 }])).toBe(30);
  });
});

describe("navigation par rôle", () => {
  it("le formateur ne voit ni la veille, ni les idées, ni l'import, ni l'administration", () => {
    const visibles = NAVIGATION.filter((n) => n.roles.includes("formateur")).map((n) => n.href);
    // « /elearning » est en plus filtré par le réglage du module (masqué par défaut)
    expect(visibles).toEqual(["/", "/cartographie", "/programmes", "/elearning", "/newsletters"]);
  });
  it("seul l'admin voit utilisateurs, réglages et journal", () => {
    for (const href of ["/utilisateurs", "/reglages", "/journal"]) {
      expect(peutVoir(href, "admin")).toBe(true);
      expect(peutVoir(href, "concepteur")).toBe(false);
    }
  });
});
