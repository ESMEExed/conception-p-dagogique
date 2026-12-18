// Étape 7 : partie de cours et schémas dessinés, ordre « cours d'abord », documents
// d'accompagnement (Queoval, capsules d'ancrage, fiche D. 6313-3-1, guide de mise en ligne).
import { describe, expect, it } from "vitest";
import { ActiviteIA, estNotee, problemesActivite, problemesSchema, type Activite, type Schema } from "@/lib/elearning/activites";
import { convertirActivite } from "@/lib/elearning/editeur";
import { controlesStoryboard, lignesEcrans, verifierScenario, type ContenuEcran, type Ecran } from "@/lib/elearning/storyboard";
import {
  DOCUMENTS, ErreurDocument, capsulesAncrage, feuillesQueoval, ficheDistance, guideMiseEnLigne, questionsDesEcrans, type EcranDocument,
} from "@/lib/elearning/documents";
import { METHODE_PRODUCTION, messageEcransModule, systemeElearning } from "@/lib/elearning/prompts";
import { ACTIVITES, activitesSimulees } from "./fixtures/activites";
import { storyboardSimule } from "./fixtures/storyboard";

type Cours = Extract<Activite, { genre: "cours" }>;
const COURS = ACTIVITES.cours as Cours;
const schema = (p: Partial<Schema>): Schema => ({ ...COURS.schemas[0], ...p });

describe("partie de cours et schémas", () => {
  it("valide, non notée, sans problème", () => {
    expect(ActiviteIA.safeParse(COURS).success).toBe(true);
    expect(estNotee(COURS)).toBe(false);
    expect(problemesActivite(COURS)).toEqual([]);
  });

  it("un cours vide ou sans « à retenir » est signalé", () => {
    const vide: Cours = { ...COURS, sections: [{ intertitre: "", texte: "" }], a_retenir: "" };
    expect(problemesActivite(vide)).toEqual(["La partie de cours n’a aucun texte.", "Pas de phrase à retenir."]);
  });

  it("schémas : éléments, colonnes, parents et alternative contrôlés", () => {
    expect(problemesSchema(schema({ items: [COURS.schemas[0].items[0]] }))[0]).toMatch(/moins de deux éléments/);
    expect(problemesSchema(schema({ alternative: " " }))[0]).toMatch(/pas d’alternative textuelle/);
    expect(problemesSchema(schema({ forme: "comparaison" }))[0]).toMatch(/au moins deux colonnes/);
    const colonnes = COURS.schemas[0].items.map((x, i) => ({ ...x, groupe: i % 2 ? "Public" : "Privé" }));
    expect(problemesSchema(schema({ forme: "comparaison", items: colonnes }))).toEqual([]);
    const arbre = [
      { libelle: "Offre", detail: "", groupe: "" },
      { libelle: "Administratif", detail: "", groupe: "" },
      { libelle: "Kbis", detail: "", groupe: "Administratif" },
      { libelle: "Assurance", detail: "", groupe: "Inconnu" },
    ];
    expect(problemesSchema(schema({ forme: "hierarchie", items: arbre }))).toEqual(["Schéma « Lire un dossier de consultation » : parent introuvable pour « Assurance »."]);
  });

  it("changer de forme garde le contenu, dans les deux sens", () => {
    const info = convertirActivite(COURS, "information");
    expect(info).toMatchObject({ genre: "information", a_retenir: COURS.a_retenir });
    expect((info as Extract<Activite, { genre: "information" }>).points_cles.join(" ")).toContain("Les critères de jugement");
    const retour = convertirActivite(ACTIVITES.information, "cours") as Cours;
    expect(retour.genre).toBe("cours");
    expect(retour.sections.length).toBeGreaterThan(0);
    expect(ActiviteIA.safeParse(retour).success).toBe(true);
  });

  it("le lecteur dessine le schéma sans image ni réseau", async () => {
    const fs = await import("node:fs");
    const js = fs.readFileSync("public/elearning-lecteur/lecteur.js", "utf8");
    expect(js).toContain("function dessinSchema");
    expect(js).toContain("cours: activiteCours");
    expect(js).not.toMatch(/<img|new Image\(|https?:\/\//);
  });
});

describe("cours d'abord : consignes et contrôles du storyboard", () => {
  it("plan classique : objectifs, cours, vérification, synthèse ; ni histoire inventée, ni pari", () => {
    const m = messageEcransModule(1, 3, false);
    expect(m).toMatch(/Objectifs du module/);
    expect(m).toMatch(/3 à 5 écrans de cours/);
    expect(m).toMatch(/vérification.*sur ce que le cours vient d’expliquer/);
    expect(m).toMatch(/Synthèse : à retenir/);
    expect(m).toMatch(/Pas d’entreprise ni de personnage inventés, pas de pari, pas de positionnement/);
    expect(m).not.toMatch(/évaluation finale/);
    expect(messageEcransModule(3, 3, true)).toMatch(/dernier module.*évaluation finale/);
    expect(METHODE_PRODUCTION).toMatch(/- cours : /);
    expect(METHODE_PRODUCTION).toMatch(/- objectifs du module \(forme information\)/);
    expect(METHODE_PRODUCTION).toMatch(/- synthèse « à retenir » \(forme information\)/);
  });

  it("les consignes de base ne demandent plus d'agir avant d'expliquer ni de fil rouge inventé", () => {
    const sys = systemeElearning("Signature").map((b) => b.text).join("\n");
    expect(sys).not.toMatch(/agir avant d.expliquer|agit avant qu/);
    expect(sys).toMatch(/Poser une question sur une notion qui n'a pas encore été expliquée/);
    expect(sys).toMatch(/sans entreprise ni personnage inventés/);
  });

  const LIGNES = [{ ordre: 1, decision: "elearning" as const }, { ordre: 2, decision: "elearning" as const }, { ordre: 4, decision: "elearning" as const }];
  const { scenario, ecrans } = storyboardSimule([1, 2, 4], 2);
  const modules = verifierScenario(scenario, LIGNES, 2).modules;
  const tous: Ecran[] = ecrans.flatMap((l, i) => lignesEcrans(i + 1, l).map((x, k) => ({ ...x, id: `e${i}-${k}`, modifie_main: false })));
  const controler = (l: Ecran[]) => controlesStoryboard({ objectifs: ["Décider", "Chiffrer"], lignes: LIGNES, modules, ecrans: l, motsParMinute: 200, dureeVisee: null }).map((c) => c.message);

  it("module sans cours, ou exercice noté avant le cours : avertissement", () => {
    expect(controler(tous)).toContain("Module 1 : aucun écran de cours (type « Partie de cours »).");
    const avecCours = tous.map((e) => (e.module === 1 && e.ordre === 3 ? { ...e, contenu: { ...e.contenu, type_activite: "cours" } as ContenuEcran } : e));
    const m = controler(avecCours);
    expect(m).not.toContain("Module 1 : aucun écran de cours (type « Partie de cours »).");
    expect(m.find((x) => x.startsWith("Module 1 : exercice noté avant le cours"))).toMatch(/M1-E2/);
  });

  it("module au plan classique (objectifs, cours, vérification, synthèse) : aucune alerte de plan", () => {
    const texte = Array.from({ length: 180 }, (_, i) => `mot${i}`).join(" ");
    const plan: [ContenuEcran["type_activite"], ContenuEcran["mouvement"], ContenuEcran["evaluation"]][] = [
      ["objectifs_module", "objectifs", "aucune"], ["cours", "cours", "aucune"], ["cours", "cours", "aucune"], ["cours", "cours", "aucune"],
      ["qcm", "verification", "formative"], ["synthese_a_retenir", "synthese", "aucune"],
    ];
    const m1 = tous.filter((e) => e.module === 1)[0];
    const classique: Ecran[] = [
      ...plan.map(([t, mv, ev], k) => ({ ...m1, id: `c${k}`, ordre: k + 1, contenu: { ...m1.contenu, type_activite: t, mouvement: mv, evaluation: ev, contenu: t === "cours" ? texte : "Court texte.", reponses: ev === "aucune" ? "" : "Choix et feedbacks." } })),
      ...tous.filter((e) => e.module !== 1),
    ];
    const m = controler(classique).filter((x) => x.startsWith("Module 1 :") && !/minutes attendues/.test(x));
    expect(m).toEqual([]);
    // Sans question de vérification : alerte
    const sansQuestion = classique.map((e) => (e.id === "c4" ? { ...e, contenu: { ...e.contenu, evaluation: "aucune" as const } } : e));
    expect(controler(sansQuestion)).toContain("Module 1 : aucune question de vérification après le cours.");
  });

  it("un écran de cours attend 150 à 250 mots, sans alerte « 80 mots »", () => {
    const long = Array.from({ length: 200 }, (_, i) => `mot${i}`).join(" ");
    const court = tous.map((e) => (e.id === "e0-2" ? { ...e, contenu: { ...e.contenu, type_activite: "cours", contenu: "Trop court." } as ContenuEcran } : e));
    expect(controler(court).find((x) => x.startsWith("M1-E3"))).toMatch(/150 à 250 attendus/);
    const juste = tous.map((e) => (e.id === "e0-2" ? { ...e, contenu: { ...e.contenu, type_activite: "cours", contenu: long } as ContenuEcran } : e));
    expect(controler(juste).some((x) => x.startsWith("M1-E3"))).toBe(false);
  });
});

/* ------------------------------------------------------------------ documents */

function ecransDocument(): { sb: ReturnType<typeof storyboardSimule>["scenario"]; ecrans: EcranDocument[] } {
  const { scenario, ecrans } = storyboardSimule([1, 2, 3], 2);
  const res: EcranDocument[] = [];
  ecrans.forEach((liste, i) => {
    const acts = activitesSimulees(i + 1, liste.map((_, k) => k + 1));
    liste.forEach((x, k) => {
      const { a_verifier: _, ...contenu } = x;
      res.push({ module: i + 1, ordre: k + 1, contenu, activite: acts.find((a) => a.ordre === k + 1)?.activite ?? null });
    });
  });
  return { sb: scenario, ecrans: res };
}

describe("questions pour Queoval", () => {
  const { ecrans } = ecransDocument();
  const qs = questionsDesEcrans(ecrans);

  it("QCM et décisions deviennent des questions fermées, avec bonnes réponses et écran d'origine", () => {
    expect(qs.length).toBeGreaterThanOrEqual(4);
    const qcm = qs.find((q) => q.enonce.startsWith("Le dossier de consultation arrive"))!;
    expect(qcm).toMatchObject({ type: "unique", bonnes: [0], ecran: "M2-E1" });
    expect(qs.find((q) => q.type === "multiple")!.bonnes).toEqual([0, 1]);
    expect(qs.some((q) => q.ecran === "M1-E2")).toBe(true); // cas à décisions
    expect(qs.every((q) => q.choix.length >= 2 && q.bonnes.length >= 1)).toBe(true);
  });

  it("une question sans bonne réponse n'est pas exportée", () => {
    const qcm = ACTIVITES.qcm as Extract<Activite, { genre: "qcm" }>;
    const faux = { ...qcm, questions: [{ ...qcm.questions[0], choix: qcm.questions[0].choix.map((c) => ({ ...c, correct: false })) }] };
    expect(questionsDesEcrans([{ ...ecrans[0], activite: faux }])).toEqual([]);
  });

  it("classeur : toutes les questions, puis l'évaluation finale à part", () => {
    expect(feuillesQueoval(qs.map((q) => ({ ...q, evaluation: "formative" as const })), { titre: "AO", reference: null, objectifs: [] }).map((x) => x.nom)).toEqual(["Toutes les questions"]);
    const avecFinale = qs.map((q, i) => (i === 0 ? { ...q, evaluation: "finale" as const } : q));
    const f = feuillesQueoval(avecFinale, { titre: "AO", reference: "IA 200", objectifs: ["Décider", "Chiffrer"] });
    expect(f.map((x) => x.nom)).toEqual(["Toutes les questions", "Évaluation finale"]);
    expect(f[1].lignes).toHaveLength(1);
    expect(f[0].colonnes.map((c) => c.titre)).toEqual(expect.arrayContaining(["N°", "Question", "Proposition A", "Bonne(s) réponse(s)", "Objectif visé", "Écran"]));
    expect(f[0].lignes).toHaveLength(qs.length);
    expect(f[0].preambule![0]).toEqual(["Module :", "IA 200 · AO"]);
  });
});

describe("capsules d'ancrage", () => {
  it("J+3, J+10, J+30 : rappel par module, questions avec réponses, application", () => {
    const { sb, ecrans } = ecransDocument();
    const c = capsulesAncrage(sb, ecrans);
    expect(c.map((x) => x.jour)).toEqual([3, 10, 30]);
    expect(c[0].blocs).toHaveLength(sb.modules.length);
    expect(c[0].blocs[0].lignes[0]).toMatch(/Sans rouvrir le module/);
    expect(c[1].blocs.length).toBeGreaterThanOrEqual(3);
    expect(c[1].blocs.every((b) => b.lignes.some((l) => l.startsWith("Réponse : ")))).toBe(true);
    expect(c[2].blocs[0].lignes[0]).toMatch(/Ce que vous avez produit : Grille go \/ no-go remplie/);
  });

  it("refusées sans modules", () => {
    expect(() => capsulesAncrage({}, [])).toThrow(ErreurDocument);
  });
});

describe("fiche d'information à distance (D. 6313-3-1)", () => {
  const { sb, ecrans } = ecransDocument();
  const base = { titre: "AO", reference: "IA 200", format: "mixte" as const, sb, ecrans, motsParMinute: 200, seuil: 80, essais: 2 };

  it("refusée tant que l'assistance n'est pas renseignée : rien n'est inventé", () => {
    expect(() => ficheDistance({ ...base, assistance: { technique: "Support" } })).toThrow(/assistance pédagogique, délai de réponse/);
  });

  it("assistance, activités et durée par module, évaluations, seuil", () => {
    const f = ficheDistance({ ...base, assistance: { technique: "Service informatique", pedagogique: "Formatrice référente", delai: "48 h ouvrées" } });
    expect(f.activites).toHaveLength(2);
    expect(f.activites[0].module).toBe("1. Décider d’y aller ou pas");
    expect(f.activites[0].duree).toMatch(/min/);
    expect(f.evaluations.join(" ")).toMatch(/Seuil de réussite : 80 %/);
    expect(f.evaluations.join(" ")).toMatch(/Évaluation finale : Cas complet noté/);
    expect(f.format).not.toBe("À préciser");
  });
});

describe("guide de mise en ligne", () => {
  it("six sections : paquet, Moodle, autres plateformes, essais, apprenants, problèmes", () => {
    const g = guideMiseEnLigne({ titre: "AO", modules: 2, duree: "35 min", seuil: 80, essais: 2, tailleSuspend: 120, assistance: {} });
    expect(g.sections.map((s) => s.titre.slice(0, 2))).toEqual(["1.", "2.", "3.", "4.", "5.", "6."]);
    const texte = g.sections.flatMap((s) => s.lignes).join("\n");
    expect(texte).toMatch(/SCORM 1\.2 .* 4096 caractères ; ce module en utilise au plus 120/);
    expect(texte).toMatch(/SCORM 2004/);
    expect(texte).toMatch(/seuil de réussite 80 %/);
    expect(texte).toMatch(/Assistance technique : à renseigner avant la mise en ligne/);
    expect(texte).not.toMatch(/argent public/i);
  });

  it("les cinq documents sont déclarés", () => {
    expect(DOCUMENTS).toEqual(["storyboard", "fiche-distance", "guide", "ancrage", "queoval"]);
  });
});
