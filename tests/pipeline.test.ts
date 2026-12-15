// Étape 8 : pipeline PROMPT4 → PROMPT19 (définitions, contrôles des sorties, prompts mis en
// cache) et exports (déroulé au format type, quiz, reprise Queoval).
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { ETAPES, ETAPE_DEROULE, ETAPE_QUIZ_ACQUIS, ETAPE_QUIZ_POSITIONNEMENT, etape } from "@/lib/pipeline/etapes";
import { controlerDeroule, controlerQuiz, controlerSortie, dureeModules, type ContexteControle } from "@/lib/pipeline/controles";
import { DerouleSchema, QuizSchema, SortieTexteSchema } from "@/lib/pipeline/schemas";
import {
  cleProduit,
  COLONNES_PRODUITS_QUEOVAL,
  derouleVersXlsx,
  NATURE_QUEOVAL,
  NIVEAU_QUEOVAL,
  queovalVersXlsx,
  quizVersXlsx,
  SPECIALITE_QUEOVAL,
} from "@/lib/pipeline/exports";
import { blocsSystemePipeline, messageEtape } from "@/lib/ia/prompts-pipeline";
import { classeurXlsx } from "@/lib/tableur";
import { DEROULE_IA300, QUIZ_ACQUIS, QUIZ_POSITIONNEMENT, texteEtape } from "./fixtures/pipeline";

const ctx: ContexteControle = { duree_heures: 3.5, duree_jours: 0.5, nb_objectifs: 3, thematique: "IA" };
const clone = <T,>(x: T): T => structuredClone(x);

/** Lit un classeur produit : noms des feuilles et texte de chaque cellule (A1 → valeur). */
async function lire(octets: Uint8Array) {
  const zip = await JSZip.loadAsync(octets);
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const noms = [...wb.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  const feuilles = await Promise.all(
    noms.map(async (_, i) => {
      const xml = await zip.file(`xl/worksheets/sheet${i + 1}.xml`)!.async("string");
      const cellules: Record<string, string> = {};
      for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const v = m[2] ?? "";
        const t = v.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? v.match(/<v>(.*?)<\/v>/)?.[1] ?? "";
        cellules[m[1]] = t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
      }
      return { xml, cellules };
    }),
  );
  return { noms, feuilles };
}

describe("définition des étapes", () => {
  it("16 étapes PROMPT4 → PROMPT19, dans l'ordre, avec une consigne brouillon chacune", () => {
    expect(ETAPES.map((e) => e.code)).toEqual(Array.from({ length: 16 }, (_, i) => `PROMPT${i + 4}`));
    expect(ETAPES.map((e) => e.ordre)).toEqual(Array.from({ length: 16 }, (_, i) => i + 4));
    for (const e of ETAPES) expect(e.brouillon.length, e.code).toBeGreaterThan(100);
  });

  it("couvre Mager, Bloom, Biggs, les 4 piliers de Dehaene et la rétro-ingénierie", () => {
    const cadres = ETAPES.map((e) => e.cadre).join(" ");
    for (const c of ["Mager", "Bloom", "Biggs", "attention", "engagement actif", "retour", "consolidation", "Rétro-ingénierie"]) {
      expect(cadres).toContain(c);
    }
  });

  it("place le déroulé et les deux quiz aux étapes prévues", () => {
    expect(etape(ETAPE_DEROULE)?.type_sortie).toBe("deroule");
    expect(etape(ETAPE_QUIZ_POSITIONNEMENT)?.type_sortie).toBe("quiz_positionnement");
    expect(etape(ETAPE_QUIZ_ACQUIS)?.type_sortie).toBe("quiz_acquis");
    expect(ETAPES.filter((e) => e.type_sortie === "texte")).toHaveLength(13);
  });

  it("ne contient jamais l'expression proscrite", () => {
    expect(ETAPES.map((e) => e.brouillon).join(" ")).not.toMatch(/argent public/i);
  });
});

describe("contrôle du déroulé", () => {
  it("accepte un déroulé conforme (J-3, durée exacte, évaluation des acquis)", () => {
    expect(DerouleSchema.parse(DEROULE_IA300)).toBeTruthy();
    expect(dureeModules(DEROULE_IA300)).toBe(3.5);
    expect(controlerDeroule(DEROULE_IA300, ctx)).toEqual({ erreurs: [], alertes: [] });
  });

  it("exige le bloc J-3 avec le test de positionnement", () => {
    const d = clone(DEROULE_IA300);
    d.blocs.shift();
    expect(controlerDeroule(d, ctx).erreurs.join()).toContain("JOUR J - 3 jours");
  });

  it("refuse une somme des durées différente de la durée de la formation", () => {
    const d = clone(DEROULE_IA300);
    d.blocs[1].lignes[1].duree_heures = 1.5;
    expect(controlerDeroule(d, ctx).erreurs.join()).toContain("(4.25 h) ne correspond pas à la durée de la formation (3.5 h)");
  });

  it("exige objectif, méthodes et évaluation sur chaque ligne", () => {
    const d = clone(DEROULE_IA300);
    d.blocs[1].lignes[2].methodes = " ";
    d.blocs[1].lignes[3].evaluation = "";
    const e = controlerDeroule(d, ctx).erreurs.join("\n");
    expect(e).toContain("ligne 3 : méthodes et activités manquantes");
    expect(e).toContain("ligne 4 : modalité de suivi et d’évaluation manquante");
  });

  it("exige l'évaluation des acquis en fin de formation", () => {
    const d = clone(DEROULE_IA300);
    d.blocs[1].lignes[4].evaluation = "Tour de table";
    expect(controlerDeroule(d, ctx).erreurs).toContain("Le dernier module doit se terminer par l’évaluation des acquis.");
  });

  it("signale un découpage qui ne suit pas les demi-journées", () => {
    expect(controlerDeroule(DEROULE_IA300, { ...ctx, duree_jours: 1, duree_heures: 3.5 }).alertes.join()).toContain("1 module(s) pour 2 demi-journée(s)");
  });

  it("rejette « argent public » et signale un plateau technique hors fabrication additive", () => {
    const d = clone(DEROULE_IA300);
    d.blocs[1].lignes[0].contenus = "Financement par l’argent public";
    d.blocs[1].lignes[1].ressources = "Banc d'essai moteur";
    const c = controlerDeroule(d, ctx);
    expect(c.erreurs.join()).toContain("argent public");
    expect(c.alertes.join()).toContain("via partenaire / site employeur");
    // La mention « via partenaire » lève l'alerte ; la fabrication additive est dispensée
    d.blocs[1].lignes[1].ressources = "Banc d'essai moteur via partenaire";
    expect(controlerDeroule(d, ctx).alertes.join()).not.toContain("plateau");
    d.blocs[1].lignes[1].ressources = "Banc d'essai moteur";
    expect(controlerDeroule(d, { ...ctx, thematique: "FA" }).alertes.join()).not.toContain("plateau");
  });
});

describe("contrôle des quiz", () => {
  it("accepte les quiz conformes", () => {
    expect(QuizSchema.parse(QUIZ_POSITIONNEMENT)).toBeTruthy();
    expect(controlerQuiz(QUIZ_POSITIONNEMENT, "quiz_positionnement", ctx)).toEqual({ erreurs: [], alertes: [] });
    expect(controlerQuiz(QUIZ_ACQUIS, "quiz_acquis", ctx)).toEqual({ erreurs: [], alertes: [] });
  });

  it("borne le nombre de questions du positionnement (8 à 15)", () => {
    const q = clone(QUIZ_POSITIONNEMENT);
    q.questions = q.questions.slice(0, 5);
    expect(controlerQuiz(q, "quiz_positionnement", ctx).erreurs[0]).toContain("5 question(s)");
  });

  it("exige au moins 2 questions par objectif et chaque objectif évalué", () => {
    const q = clone(QUIZ_ACQUIS);
    q.questions = q.questions.filter((x) => x.objectif !== 2);
    const e = controlerQuiz(q, "quiz_acquis", ctx).erreurs.join("\n");
    expect(e).toContain("il en faut au moins 6");
    expect(e).toContain("Aucune question n’évalue l’objectif pédagogique n° 2.");
  });

  it("vérifie les propositions, la bonne réponse, l'objectif et les doublons", () => {
    const q = clone(QUIZ_POSITIONNEMENT);
    q.questions[0].choix = ["A", "B", "C"];
    q.questions[1].choix = ["Oui", "oui", "Non", "Peut-être"];
    q.questions[2].bonne_reponse = 4;
    q.questions[3].objectif = 9;
    q.questions[4].enonce = q.questions[5].enonce;
    const e = controlerQuiz(q, "quiz_positionnement", ctx).erreurs.join("\n");
    expect(e).toContain("Question 1 : 3 proposition(s) au lieu de 4.");
    expect(e).toContain("Question 2 : propositions vides ou identiques.");
    expect(e).toContain("Question 3 : la bonne réponse ne désigne aucune proposition.");
    expect(e).toContain("Question 4 : objectif n° 9 inexistant dans la fiche.");
    expect(e).toContain("Question 6 : question en double.");
  });

  it("signale une bonne réponse toujours à la même place et des acquis trop peu opérationnels", () => {
    const q = clone(QUIZ_ACQUIS);
    q.questions.forEach((x) => { x.bonne_reponse = 0; x.niveau_bloom = "memoriser"; });
    const a = controlerQuiz(q, "quiz_acquis", ctx).alertes.join("\n");
    expect(a).toContain("toujours à la même position");
    expect(a).toContain("Moins d’un tiers");
  });

  it("contrôle aussi une analyse (vide, argent public)", () => {
    expect(controlerSortie("texte", texteEtape("PROMPT4"), ctx)).toEqual({ erreurs: [], alertes: [] });
    const vide = SortieTexteSchema.parse({ synthese: "Court.", points_cles: [], points_a_valider: [] });
    expect(controlerSortie("texte", vide, ctx).erreurs).toContain("L’analyse est vide ou trop courte.");
    const t = { ...texteEtape("PROMPT5"), points_cles: ["Pas d’argent  public"] };
    expect(controlerSortie("texte", t, ctx).erreurs.join()).toContain("argent public");
  });
});

describe("prompts du pipeline", () => {
  const contexte = { thematiques: [{ code: "IA", libelle: "Intelligence artificielle", famille: "NUMERIQUE" }], formations: [] };

  it("système : règles ESME, signature et catalogue en cache, puis règles du pipeline en cache", async () => {
    const blocs = await blocsSystemePipeline(contexte);
    const caches = blocs.filter((b) => b.cache_control);
    expect(caches).toHaveLength(2);
    expect(blocs.at(-1)!.text).toContain("PLAN DU PIPELINE");
    expect(blocs.at(-1)!.text).toContain("PROMPT19 · Retour sur la fiche");
    expect(blocs.map((b) => b.text).join()).toContain("<signature_pedagogique>");
    // Rien de variable dans le système : deux appels donnent le même préfixe (cache)
    expect(JSON.stringify(await blocsSystemePipeline(contexte))).toBe(JSON.stringify(blocs));
  });

  it("message : sorties précédentes en blocs séparés, cache sur la dernière, consigne à la fin", () => {
    const def = etape("PROMPT6")!;
    const blocs = messageEtape({
      programme: FICHE_IA_300,
      precedentes: [
        { code: "PROMPT4", titre: "A", sortie: texteEtape("PROMPT4") },
        { code: "PROMPT5", titre: "B", sortie: texteEtape("PROMPT5") },
      ],
      etape: def,
      consigne: "Rédige les objectifs.",
      precision: "Public de techniciens",
    });
    expect(blocs).toHaveLength(4);
    expect(blocs[0].text).toContain("<programme>");
    expect(blocs[2].text).toContain('<sortie_etape code="PROMPT5"');
    expect(blocs.map((b) => Boolean(b.cache_control))).toEqual([false, false, true, false]);
    expect(blocs[3].text).toContain("Exécute maintenant l’étape PROMPT6 · Objectifs opérationnels (Mager)");
    expect(blocs[3].text).toContain("Rédige les objectifs.");
    expect(blocs[3].text).toContain("Précision de l’équipe pour cette exécution :\nPublic de techniciens");
  });

  it("première étape : le cache est posé sur la fiche", () => {
    const blocs = messageEtape({ programme: FICHE_IA_300, precedentes: [], etape: etape("PROMPT4")!, consigne: "x".repeat(30), precision: " " });
    expect(blocs).toHaveLength(2);
    expect(blocs[0].cache_control).toBeTruthy();
    expect(blocs[1].text).not.toContain("Précision");
  });
});

describe("exports", () => {
  it("déroulé : cartouche du déroulé type, 9 colonnes, J-3, total des modules", async () => {
    const { noms, feuilles } = await lire(
      await derouleVersXlsx(DEROULE_IA300, { ref: "IA 300", fiche: FICHE_IA_300, dureeHeures: 3.5, date: new Date("2026-12-14") }),
    );
    expect(noms).toEqual(["Déroulé pédagogique"]);
    const c = feuilles[0].cellules;
    expect(c.A1).toBe("FORMATION :");
    expect(c.B1).toBe("IA 300 – Exploitez pleinement l’IA générative grâce au prompt engineering");
    expect(c.B2).toBe("Inter / Intra");
    expect(c.B4).toBe("3,5");
    expect(c.A7).toBe("Objectif de la formation (stratégique) :");
    // Le tableau commence après une ligne vide
    expect([c.A9, c.B9, c.C9, c.I9]).toEqual(["JOUR", "HORAIRE", "DURÉE en heures", "Modalité de suivi et d'évaluation"]);
    expect(c.A10).toBe("JOUR J - 3 jours");
    expect(c.I10).toBe("Quiz : test de positionnement");
    expect(c.A11).toBe("Jour 1 - Module 1 (1ère demi-journée)");
    expect(c.A12 ?? "").toBe("");
    expect([c.A16, c.C16]).toEqual(["TOTAL des modules", "3.5"]);
    expect(feuilles[0].xml).toContain('<pane ySplit="9" topLeftCell="A10"');
  });

  it("quiz : un onglet par quiz, bonne réponse en lettre, objectif visé en clair", async () => {
    const { noms, feuilles } = await lire(await quizVersXlsx({ positionnement: QUIZ_POSITIONNEMENT, acquis: QUIZ_ACQUIS }, FICHE_IA_300.objectifs));
    expect(noms).toEqual(["Positionnement J-3", "Évaluation des acquis"]);
    const a = feuilles[1].cellules;
    expect(a.A1).toBe("Consigne :");
    expect([a.A3, a.B3, a.C3, a.G3, a.H3]).toEqual(["N°", "Question", "Proposition A", "Bonne réponse", "Objectif visé"]);
    expect(a.G4).toBe("B"); // question 1 : bonne_reponse 1
    expect(a.H4).toBe(`1. ${FICHE_IA_300.objectifs[0]}`);
    expect(a.I4).toBe("Comprendre");
    expect(feuilles[0].cellules.H4).toBe("Prérequis"); // objectif 0
  });

  it("Queoval : onglets et colonnes du modèle de reprise, programmes sans réf. écartés", async () => {
    const autre = { ...FICHE_IA_300, titre: "Sans référence" };
    const { octets, nb, ignores } = await queovalVersXlsx([
      { ref: "IA 300", thematique: "IA", libelleThematique: "Intelligence artificielle", dureeHeures: 3.5, fiche: FICHE_IA_300 },
      { ref: null, thematique: "IA", libelleThematique: "Intelligence artificielle", dureeHeures: 7, fiche: autre },
    ]);
    expect(nb).toBe(1);
    expect(ignores).toEqual(["« Sans référence » : sans référence ou sans sous-thématique."]);
    const { noms, feuilles } = await lire(octets);
    expect(noms).toEqual(["Reprise catégorie", "Reprise Produits"]);
    expect(feuilles[0].cellules).toMatchObject({ A1: "Nom Catalogue Formation", B1: "Clé unique Catégorie", C1: "Nom Catégorie", B2: "IA", C2: "Intelligence artificielle" });

    const p = feuilles[1].cellules;
    const lettres = "ABCDEFGHIJKLMNOPQRST".split("");
    expect(lettres.map((l) => p[`${l}1`])).toEqual([...COLONNES_PRODUITS_QUEOVAL]);
    expect([p.A2, p.B2, p.C2, p.E2]).toEqual(["IA", "IA300", "IA 300", "3.5"]);
    expect([p.H2, p.I2, p.J2]).toEqual([NIVEAU_QUEOVAL, SPECIALITE_QUEOVAL.IA, NATURE_QUEOVAL]);
    expect([p.M2, p.N2, p.O2, p.P2]).toEqual(["1", "Forfait", "Forfait prix unitaire", "Formation"]);
    expect(p.Q2).toContain("À l’issue de la formation, le participant sera capable de :\n- Comprendre le fonctionnement");
    expect(p.R2).toContain("OUVERTURE ET DÉMYSTIFICATION DE L’IA");
    expect(p.R2).toContain("Évaluation individuelle finale des acquis");
    expect(p.S2.startsWith("La formation repose sur une pédagogie active et expérientielle, combinant :")).toBe(true);
    expect(p.T2).toBe("Tous collaborateurs");
  });

  it("Queoval : chaque sous-thématique a une spécialité issue de la liste du modèle", () => {
    const listeModele = [
      "Energie, génie climatique",
      "Electricité, électronique",
      "Technologies industrielles fondamentales",
      "Informatique, traitement de l'information, réseaux de transmission",
      "Développement des capacités comportementales et relationnelles",
      "Spécialités plurivalentes des échanges et de la gestion",
    ];
    for (const code of ["ENR", "PV", "SGRID", "STK", "HT", "ENRJ", "DATAC", "FA", "DL", "IA", "CYB", "LEAD", "INTR", "PROJ", "STRA", "SOFT"]) {
      expect(listeModele, code).toContain(SPECIALITE_QUEOVAL[code]);
    }
    expect(cleProduit("enrj 210")).toBe("ENRJ210");
  });

  it("classeur multi-feuilles : noms nettoyés, tronqués et uniques", async () => {
    const f = { colonnes: [{ titre: "A" }], lignes: [["x"]] };
    const { noms } = await lire(await classeurXlsx([{ nom: "Quiz : acquis/final", ...f }, { nom: "Quiz : acquis/final", ...f }, { nom: "x".repeat(40), ...f }]));
    expect(noms).toEqual(["Quiz   acquis final", "Quiz   acquis final 2", "x".repeat(31)]);
  });
});
