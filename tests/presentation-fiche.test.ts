// Formulations et structure du modèle PowerPoint « Fiche Prog » (SOFT 300).
import { describe, expect, it } from "vitest";
import { FICHE_SOFT_300 } from "@/lib/fiche/exemples";
import { FicheSchema } from "@/lib/fiche/schema";
import { METHODES_STANDARD, PREREQUIS_AUCUN, methodesFiche, prerequisFiche, programmeFiche } from "@/lib/fiche/presentation";

describe("prérequis affichés", () => {
  it("retire l'auto-positionnement, qui relève de l'évaluation", () => {
    expect(prerequisFiche({ prerequis: ["Notions de Python.", "Auto-positionnement individuel initial."] })).toEqual(["Notions de Python."]);
  });
  it("donne la formule du modèle quand il n'y a rien ou « aucun »", () => {
    expect(prerequisFiche({ prerequis: ["Auto-positionnement individuel initial."] })).toEqual([PREREQUIS_AUCUN]);
    expect(prerequisFiche({ prerequis: ["Aucun prérequis.", "Auto-positionnement individuel initial."] })).toEqual([PREREQUIS_AUCUN]);
  });
});

describe("méthodes affichées", () => {
  it("reprend les méthodes du modèle quand la fiche n'en a pas", () => {
    expect(methodesFiche({ methodes: [] })).toEqual(METHODES_STANDARD);
    expect(methodesFiche({ methodes: [":"] })).toEqual(METHODES_STANDARD);
    expect(methodesFiche({ methodes: ["Études de cas"] })).toEqual(["Études de cas"]);
  });
});

describe("programme affiché", () => {
  it("garde les séquences déjà titrées par thème", () => {
    expect(programmeFiche(FICHE_SOFT_300)).toEqual(FICHE_SOFT_300.programme);
  });
  it("remplace un créneau horaire par le thème, puis une puce par élément", () => {
    const [s] = programmeFiche({
      programme: [{ titre: "Jour 1 matin", intro: "L'IA dans la production : planification et ordonnancement, qualité prédictive ; retours d'expérience.", points: [] }],
    });
    expect(s).toEqual({
      titre: "L'IA dans la production",
      intro: "",
      points: [
        { label: "", texte: "Planification et ordonnancement, qualité prédictive" },
        { label: "", texte: "Retours d'expérience" },
      ],
    });
  });
  it("sans deux-points, le premier élément devient le titre", () => {
    const [s] = programmeFiche({ programme: [{ titre: "Après-midi", intro: "Audits ; analyse des incidents ; reporting environnemental.", points: [] }] });
    expect(s.titre).toBe("Audits");
    expect(s.points.map((p) => p.texte)).toEqual(["Analyse des incidents", "Reporting environnemental"]);
  });
});

describe("programme affiché (titre long)", () => {
  it("garde la première proposition comme titre", () => {
    const [s] = programmeFiche({
      programme: [{ titre: "Jour 1 après-midi", intro: "Cartographier son flux, repérer les pertes (rendement, rebuts, attentes), choisir ses cas d'usage ; données disponibles (capteurs, MES).", points: [] }],
    });
    expect(s.titre).toBe("Cartographier son flux");
    expect(s.points.map((p) => p.texte)).toEqual([
      "Repérer les pertes (rendement, rebuts, attentes)", "Choisir ses cas d'usage", "Données disponibles (capteurs, MES)",
    ]);
  });
});

describe("modèle SOFT 300", () => {
  it("est une fiche valide", () => {
    expect(FicheSchema.parse(FICHE_SOFT_300)).toEqual(FICHE_SOFT_300);
  });
});
