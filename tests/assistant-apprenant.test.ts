// Assistant des apprenants : assemblage du cours (seule « mémoire » de l'assistant), validité
// des liens et consignes (réponses limitées au cours).
import { describe, expect, it } from "vitest";
import { assemblerCorpus, CORPUS_MAX, lienAssistantValable, texteMemo, texteSupportDepose, texteSupportGenere } from "@/lib/assistant-apprenant/regles";
import { consignesApprenant } from "@/lib/assistant-apprenant/ia";
import type { Memo, PartieSupport } from "@/lib/livrables/schemas";

const diapo = (titre: string, extra: Partial<PartieSupport["diapositives"][number]> = {}): PartieSupport["diapositives"][number] => ({
  type: "contenu", titre, points: ["Premier point", "Second point"], colonne_droite: [], intitules_colonnes: [], a_retenir: "", duree_minutes: 0, notes: "", ...extra,
});

describe("texte du support rédigé dans Forge", () => {
  it("garde modules, objectifs, diapositives, messages clés et notes du formateur", () => {
    const t = texteSupportGenere([
      { titre: "Cartographier les risques", objectifs: ["Identifier les actifs"], diapositives: [diapo("Les actifs", { a_retenir: "Pas d’actif, pas de risque", notes: "Exemple de l’usine" })] },
      { titre: "Réagir à un incident", objectifs: [], diapositives: [diapo("Avant / après", { type: "comparaison", intitules_colonnes: ["À faire", "À éviter"], colonne_droite: ["Paniquer"] })] },
    ]);
    expect(t).toContain("## Module 1 : Cartographier les risques");
    expect(t).toContain("- Identifier les actifs");
    expect(t).toContain("### Diapositive 1.1 : Les actifs");
    expect(t).toContain("À retenir : Pas d’actif, pas de risque");
    expect(t).toContain("Explications : Exemple de l’usine");
    expect(t).toContain("À éviter :\n- Paniquer");
  });
});

describe("fiche mémo et support déposé", () => {
  it("mettent tout le texte utile", () => {
    const memo: Memo = {
      titre: "Mémo", accroche: "Pour agir vite", rubriques: [{ titre: "Bases", points: ["Point A"] }], methode: ["Étape 1 : observer"],
      pieges: ["Oublier la sauvegarde"], glossaire: [{ terme: "SOC", definition: "Centre de supervision" }], des_demain: ["Lister les actifs"],
    };
    const m = texteMemo(memo);
    for (const x of ["Pour agir vite", "- Point A", "Étape 1 : observer", "Oublier la sauvegarde", "SOC : Centre de supervision", "Lister les actifs"]) expect(m).toContain(x);
    const d = texteSupportDepose("cours.pptx", [{ numero: 3, texte: "Le pare-feu filtre", notes: "Montrer la console" }]);
    expect(d).toContain("### Page 3");
    expect(d).toContain("Explications : Montrer la console");
  });
});

describe("assemblage du cours", () => {
  const base = { titre: "Cybersécurité industrielle", ref: "CYB 300", objectifGeneral: "Sécuriser un site", objectifs: ["Évaluer", "Protéger"], support: "S".repeat(100), memo: "MEMO" };
  it("met titre, objectifs, support puis mémo", () => {
    const { corpus, tronque } = assemblerCorpus(base);
    expect(tronque).toBe(false);
    expect(corpus.startsWith("# CYB 300 · Cybersécurité industrielle")).toBe(true);
    expect(corpus.indexOf("Objectif général")).toBeLessThan(corpus.indexOf("SSS"));
    expect(corpus.trimEnd().endsWith("MEMO")).toBe(true);
  });
  it("coupe le support (jamais le mémo) au-delà de la taille maximale", () => {
    const { corpus, tronque } = assemblerCorpus({ ...base, support: "x".repeat(CORPUS_MAX * 2) });
    expect(tronque).toBe(true);
    expect(corpus.length).toBeLessThanOrEqual(CORPUS_MAX);
    expect(corpus).toContain("[…]");
    expect(corpus.trimEnd().endsWith("MEMO")).toBe(true);
  });
});

describe("validité d’un lien", () => {
  const maintenant = Date.parse("2027-01-10T10:00:00Z");
  it("refuse un lien révoqué ou expiré", () => {
    expect(lienAssistantValable({ expire_le: "2027-02-01T00:00:00Z", revoque: false }, maintenant)).toBe(true);
    expect(lienAssistantValable({ expire_le: "2027-02-01T00:00:00Z", revoque: true }, maintenant)).toBe(false);
    expect(lienAssistantValable({ expire_le: "2027-01-01T00:00:00Z", revoque: false }, maintenant)).toBe(false);
  });
});

describe("consignes de l’assistant", () => {
  it("limitent les réponses au cours et protègent les données", () => {
    const c = consignesApprenant("Cybersécurité industrielle");
    expect(c).toContain("« Cybersécurité industrielle »");
    expect(c).toMatch(/uniquement à partir du cours/);
    expect(c).toMatch(/n’est pas traité dans le cours/);
    expect(c).toMatch(/données personnelles/);
  });
});
