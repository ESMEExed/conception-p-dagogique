import { describe, expect, it } from "vitest";
import { ActiviteIA, LIBELLES_GENRE, type Activite, type Genre } from "@/lib/elearning/activites";
import {
  activiteVide, apercuValable, apresSuppression, comparerTextes, convertirActivite, deplacer, dispositionGraphe, inserer,
  instantaneDe, matiere, modeleElement, planRetour, textesActivite, type EcranInstantane, type Place,
} from "@/lib/elearning/editeur";
import { ACTIVITES } from "./fixtures/activites";

const GENRES = Object.keys(LIBELLES_GENRE) as Genre[];
const plan = (): Place[] => [
  { id: "a", module: 1, ordre: 1 }, { id: "b", module: 1, ordre: 2 }, { id: "c", module: 1, ordre: 3 },
  { id: "d", module: 2, ordre: 1 }, { id: "e", module: 2, ordre: 2 },
];

describe("changer la forme d'une activité", () => {
  it("toute forme devient toute autre forme valide", () => {
    for (const a of Object.values(ACTIVITES) as Activite[]) {
      for (const g of GENRES) {
        const r = convertirActivite(a, g);
        expect(r.genre).toBe(g);
        expect(ActiviteIA.safeParse(r).success).toBe(true);
      }
    }
  });

  it("garde le contenu : consigne, choix et feedbacks", () => {
    const qcm = convertirActivite(ACTIVITES.decisions, "qcm");
    const m = matiere(ACTIVITES.decisions);
    expect(qcm.genre === "qcm" && qcm.questions[0].enonce).toBe(m.consigne);
    expect(qcm.genre === "qcm" && qcm.questions[0].choix).toEqual(m.choix);
    // Erreurs → QCM : chaque passage devient un choix ; les erreurs, les bonnes réponses
    const q2 = convertirActivite(ACTIVITES.erreurs, "qcm");
    expect(q2.genre === "qcm" && q2.questions[0].type).toBe("multiple");
    expect(q2.genre === "qcm" && q2.questions[0].choix.filter((c) => c.correct).length).toBe(2);
    // Branches → décisions : la situation de départ devient la question, les choix gagnants les bonnes réponses
    const d = convertirActivite(ACTIVITES.branches, "decisions");
    expect(d.genre === "decisions" && d.etapes[0].question).toContain("on y va");
    expect(d.genre === "decisions" && d.etapes[0].choix.map((c) => c.correct)).toEqual([false, false]);
    // Tri → information : les éléments deviennent des points clés
    const i = convertirActivite(ACTIVITES.tri, "information");
    expect(i.genre === "information" && i.points_cles).toEqual(["Attestation d’assurance", "Mémoire technique", "Planning de réalisation"]);
    // Aller-retour vers la même forme : rien ne change
    expect(convertirActivite(ACTIVITES.qcm, "qcm")).toBe(ACTIVITES.qcm);
  });

  it("une activité vide de chaque forme, et des éléments vides pour chaque liste", () => {
    for (const g of GENRES) expect(ActiviteIA.safeParse(activiteVide(g)).success).toBe(true);
    expect(modeleElement("choix")).toEqual({ texte: "", correct: false, feedback: "" });
    expect(modeleElement("points_cles")).toBe("");
  });
});

describe("plan des écrans", () => {
  it("monter et descendre dans un module, puis passer au module voisin", () => {
    expect(deplacer(plan(), "b", -1, 2)).toEqual([{ id: "b", module: 1, ordre: 1 }, { id: "a", module: 1, ordre: 2 }]);
    // En bas du module 1 : passe en tête du module 2
    const r = deplacer(plan(), "c", 1, 2);
    expect(r).toEqual(expect.arrayContaining([{ id: "c", module: 2, ordre: 1 }, { id: "d", module: 2, ordre: 2 }, { id: "e", module: 2, ordre: 3 }]));
    // En haut du module 2 : passe à la fin du module 1
    expect(deplacer(plan(), "d", -1, 2)).toEqual([{ id: "d", module: 1, ordre: 4 }, { id: "e", module: 2, ordre: 1 }]);
    // Bords du module : rien
    expect(deplacer(plan(), "a", -1, 2)).toEqual([]);
    expect(deplacer(plan(), "e", 1, 2)).toEqual([]);
    expect(deplacer(plan(), "zz", 1, 2)).toEqual([]);
  });

  it("insérer après un écran décale les suivants ; supprimer les fait remonter", () => {
    expect(inserer(plan(), 1, "a")).toEqual({ ordre: 2, decalages: [{ id: "b", module: 1, ordre: 3 }, { id: "c", module: 1, ordre: 4 }] });
    expect(inserer(plan(), 2, null)).toEqual({ ordre: 3, decalages: [] });
    expect(apresSuppression(plan(), "a")).toEqual([{ id: "b", module: 1, ordre: 1 }, { id: "c", module: 1, ordre: 2 }]);
    expect(apresSuppression(plan(), "e")).toEqual([]);
  });
});

describe("versions", () => {
  it("instantané trié, et retour : écrans en trop supprimés, ceux de la version réécrits", () => {
    const ecran = (id: string, module: number, ordre: number): EcranInstantane => ({
      id, module, ordre, contenu: { titre: id } as EcranInstantane["contenu"], a_verifier: [], modifie_main: false, activite: null, activite_modifiee: false,
    });
    const v = instantaneDe({ modules: [] }, [ecran("b", 1, 2), ecran("a", 1, 1)]);
    expect(v.ecrans.map((e) => e.id)).toEqual(["a", "b"]);
    expect(planRetour(["a", "b", "nouveau"], v)).toEqual({ supprimer: ["nouveau"], ecrire: v.ecrans });
  });
});

describe("graphe d'un scénario", () => {
  it("colonnes depuis le départ, fins à droite, flèches entre les boîtes", () => {
    const a = ACTIVITES.branches as Extract<Activite, { genre: "branches" }>;
    const g = dispositionGraphe(a);
    const x = (id: string) => g.boites.find((b) => b.id === id)!.x;
    expect(x("n1")).toBeLessThan(x("n2"));
    expect(x("n2")).toBeLessThan(x("f1"));
    expect(g.boites.find((b) => b.id === "n1")!.etat).toBe("depart");
    expect(g.boites.find((b) => b.id === "f1")!.etat).toBe("reussite");
    expect(g.liens).toHaveLength(4);
    expect(g.liens.every((l) => !l.inconnu)).toBe(true);
  });

  it("signale l'impasse, la situation jamais atteinte et le choix qui mène nulle part", () => {
    const a = ACTIVITES.branches as Extract<Activite, { genre: "branches" }>;
    const casse: typeof a = {
      ...a,
      noeuds: [
        ...a.noeuds.map((n) => (n.id === "n2" ? { ...n, choix: [{ texte: "Je tourne en rond", vers: "n3", feedback: "…" }] } : n)),
        { id: "n3", situation: "Rien ne bouge.", choix: [{ texte: "Retour", vers: "n2", feedback: "…" }] },
        { id: "n4", situation: "Orpheline.", choix: [{ texte: "Vers rien", vers: "x9", feedback: "…" }] },
      ],
    };
    const g = dispositionGraphe(casse);
    const etat = (id: string) => g.boites.find((b) => b.id === id)!.etat;
    expect(etat("n2")).toBe("impasse");
    expect(etat("n3")).toBe("impasse");
    expect(etat("n4")).toBe("inatteignable");
    expect(g.liens.find((l) => l.vers === "x9")!.inconnu).toBe(true);
  });
});

describe("avant / après", () => {
  it("textes lisibles, et seules les lignes changées sont marquées", () => {
    const t = textesActivite(ACTIVITES.qcm);
    expect(t[0].chemin).toBe("Question 1 · Type");
    expect(t.some((x) => x.chemin === "Question 1 · Choix 2 · Feedback")).toBe(true);
    const apres = structuredClone(ACTIVITES.qcm) as Extract<Activite, { genre: "qcm" }>;
    apres.questions[0].indice = "Relisez le règlement de consultation.";
    const c = comparerTextes(ACTIVITES.qcm, apres).filter((l) => l.change);
    expect(c).toEqual([{ chemin: "Question 1 · Indice", avant: (ACTIVITES.qcm as Extract<Activite, { genre: "qcm" }>).questions[0].indice, apres: "Relisez le règlement de consultation.", change: true }]);
  });
});

describe("aperçu protégé", () => {
  it("valable jusqu'à l'expiration, jamais une fois révoqué", () => {
    const t = Date.parse("2026-12-17T12:00:00Z");
    expect(apercuValable({ expire_le: "2026-12-18T12:00:00Z", revoque: false }, t)).toBe(true);
    expect(apercuValable({ expire_le: "2026-12-16T12:00:00Z", revoque: false }, t)).toBe(false);
    expect(apercuValable({ expire_le: "2026-12-18T12:00:00Z", revoque: true }, t)).toBe(false);
  });
});
