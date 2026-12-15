// Newsletter trimestrielle : règles pures (sources, quiz, score, période), sans base ni API.
import { describe, expect, it } from "vitest";
import {
  erreursPublication,
  noterQuiz,
  periodeTrimestre,
  traiterNewsletterGeneree,
  type NewsletterGeneree,
  type Source,
} from "@/lib/newsletter/regles";
import { messageNewsletter, REGLES_NEWSLETTER } from "@/lib/ia/generer-newsletter";

const reperes = new Map<string, Source[]>([
  ["N1", [{ url: "https://www.legifrance.gouv.fr/a", titre: "Légifrance" }]],
  ["N2", [{ url: "https://travail-emploi.gouv.fr/b", titre: "Ministère" }, { url: "https://www.legifrance.gouv.fr/a", titre: "Légifrance" }]],
]);

const question = (bonne = 0, choix = ["A", "B", "C"]) => ({ question: "Quelle date ?", choix, bonne, explication: "Parce que." });

const sortie = (p: Partial<NewsletterGeneree> = {}): NewsletterGeneree => ({
  titre: " La lettre des formateurs – hiver 2027 ",
  edito: "Un trimestre chargé. Financé par l’argent public. Bonne lecture.",
  rubriques: [
    { titre: "Réglementation", texte: "Un décret paraît. Il change les audits.", sources: ["N1", "n2 "] },
    { titre: "Rumeur", texte: "Sans source.", sources: ["N9"] },
  ],
  quiz: [question(1), question(5), question(0, ["A", "A", "B"]), question(2, ["A", "B", "C", "D"])],
  ...p,
});

describe("post-traitement de la newsletter rédigée", () => {
  const n = traiterNewsletterGeneree(sortie(), reperes);

  it("relie chaque rubrique aux vraies sources, sans doublon", () => {
    expect(n.rubriques).toHaveLength(1);
    expect(n.rubriques[0].sources.map((s) => s.url)).toEqual(["https://www.legifrance.gouv.fr/a", "https://travail-emploi.gouv.fr/b"]);
  });

  it("écarte une rubrique sans source de veille", () => {
    expect(n.ecarts.some((e) => e.includes("Rumeur"))).toBe(true);
  });

  it("retire les phrases « argent public »", () => {
    expect(n.edito).toBe("Un trimestre chargé. Bonne lecture.");
  });

  it("écarte les questions mal formées et sépare le corrigé des questions", () => {
    expect(n.quiz).toHaveLength(2);
    expect(n.quiz[0]).toEqual({ question: "Quelle date ?", choix: ["A", "B", "C"] });
    expect(n.quiz[0]).not.toHaveProperty("bonne");
    expect(n.corrige.map((c) => c.bonne)).toEqual([1, 2]);
  });

  it("garde au plus 10 questions", () => {
    const longue = traiterNewsletterGeneree(sortie({ quiz: Array.from({ length: 14 }, () => question(1)) }), reperes);
    expect(longue.quiz).toHaveLength(10);
    expect(longue.corrige).toHaveLength(10);
  });
});

describe("quiz et publication", () => {
  it("compte les bonnes réponses", () => {
    expect(noterQuiz([1, 0, 2], [{ bonne: 1, explication: "" }, { bonne: 1, explication: "" }, { bonne: 2, explication: "" }])).toEqual({ score: 2, total: 3 });
  });

  it("refuse la publication sans rubrique ou avec moins de 5 questions", () => {
    expect(erreursPublication({ rubriques: [], quiz: [1, 2, 3, 4, 5] })).toHaveLength(1);
    expect(erreursPublication({ rubriques: [1], quiz: [1, 2] })[0]).toMatch(/5 questions/);
    expect(erreursPublication({ rubriques: [1], quiz: [1, 2, 3, 4, 5] })).toEqual([]);
  });

  it("couvre le trimestre écoulé", () => {
    expect(periodeTrimestre(new Date("2027-04-01T06:00:00Z"))).toEqual({ debut: "2027-01-01", fin: "2027-03-31" });
  });
});

describe("consignes de rédaction", () => {
  it("imposent les sources de la veille et interdisent « argent public » sans le dire ailleurs", () => {
    expect(REGLES_NEWSLETTER).toMatch(/N’utilise que les faits des notes de veille/);
    expect(REGLES_NEWSLETTER).toMatch(/N’écris jamais l’expression « argent public »/);
  });

  it("transmet les notes avec leurs repères", () => {
    const m = messageNewsletter({ debut: "2027-01-01", fin: "2027-03-31", notes: [{ repere: "N1", flux: "Qualité Qualiopi", titre: "Audit", resume: "R", faits: ["F1"] }] });
    expect(m).toContain('<note repere="N1" flux="Qualité Qualiopi">');
    expect(m).toContain("- F1");
  });
});
