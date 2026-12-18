// Storyboard e-learning : garde-fous sur la sortie de l'IA, durées calculées, couverture et contrôles.
import { describe, expect, it } from "vitest";
import {
  bloquants, compterMots, controlesStoryboard, couverture, dureeEcran, durees, identifiantEcran, lignesEcrans,
  verifierEcrans, verifierScenario, ErreurStoryboard, type Ecran,
} from "@/lib/elearning/storyboard";
import { tacheEnCours, type Generation } from "@/lib/elearning/donnees";
import { storyboardSimule } from "./fixtures/storyboard";

const LIGNES = [
  { ordre: 1, decision: "elearning" as const },
  { ordre: 2, decision: "elearning" as const },
  { ordre: 3, decision: "synchrone" as const },
  { ordre: 4, decision: "elearning" as const },
];
const OBJECTIFS = ["Analyser un DCE", "Décider go / no-go", "Chiffrer une offre"];

function ecransDe(ecrans: ReturnType<typeof storyboardSimule>["ecrans"]): Ecran[] {
  return ecrans.flatMap((liste, i) => lignesEcrans(i + 1, liste).map((l, k) => ({ ...l, id: `e${i}-${k}`, modifie_main: false })));
}

function base() {
  const { scenario, ecrans } = storyboardSimule([1, 2, 4], 3);
  return { modules: verifierScenario(scenario, LIGNES, 3).modules, ecrans: ecransDe(ecrans) };
}

const controles = (modules: ReturnType<typeof base>["modules"], ecrans: Ecran[], dureeVisee: number | null = null) =>
  controlesStoryboard({ objectifs: OBJECTIFS, lignes: LIGNES, modules, ecrans, motsParMinute: 200, dureeVisee });

describe("sortie de l'IA", () => {
  it("scénario : refuse une séquence ou un objectif inconnu, ou une séquence e-learning oubliée", () => {
    const { scenario } = storyboardSimule([1, 2, 4], 3);
    expect(() => verifierScenario({ ...scenario, modules: [] }, LIGNES, 3)).toThrow(ErreurStoryboard);
    expect(() => verifierScenario({ ...scenario, modules: [{ ...scenario.modules[0], sequences: [9] }, scenario.modules[1]] }, LIGNES, 3)).toThrow(/S9/);
    expect(() => verifierScenario({ ...scenario, modules: [{ ...scenario.modules[0], objectifs: [4] }, scenario.modules[1]] }, LIGNES, 3)).toThrow(/Objectifs inconnus/);
    expect(() => verifierScenario({ ...scenario, modules: [scenario.modules[0]] }, LIGNES, 3)).toThrow(/S4/);
  });

  it("scénario : séquences et objectifs dédoublonnés et triés", () => {
    const { scenario } = storyboardSimule([1, 2, 4], 3);
    const m = { ...scenario.modules[0], sequences: [2, 1, 2], objectifs: [3, 1, 3] };
    expect(verifierScenario({ ...scenario, modules: [m, scenario.modules[1]] }, LIGNES, 3).modules[0]).toMatchObject({ sequences: [1, 2], objectifs: [1, 3] });
  });

  it("écrans : refuse séquence ou objectif inconnu ; nettoie sources et points à vérifier", () => {
    const [m1] = storyboardSimule([1, 2, 4], 3).ecrans;
    expect(() => verifierEcrans([], LIGNES, 3)).toThrow(/aucun écran/);
    expect(() => verifierEcrans([{ ...m1[0], sequence: 7 }], LIGNES, 3)).toThrow(/S7/);
    expect(() => verifierEcrans([{ ...m1[0], objectif: 0 }], LIGNES, 3)).toThrow(/objectifs inconnus/);
    const [e] = verifierEcrans([{ ...m1[0], sources: [" A ", ""], a_verifier: ["", " chiffre "] }], LIGNES, 3);
    expect(e).toMatchObject({ sources: ["A"], a_verifier: ["chiffre"] });
  });

  it("les lignes écrites numérotent les écrans à partir de 1 et séparent les points à vérifier", () => {
    const [m1] = storyboardSimule([1, 2, 4], 3).ecrans;
    const l = lignesEcrans(2, m1);
    expect(l.map((x) => x.ordre)).toEqual(m1.map((_, i) => i + 1));
    expect(l[0]).toMatchObject({ module: 2, a_verifier: [{ texte: "Délai légal minimal de remise des offres" }] });
    expect(l[0].contenu).not.toHaveProperty("a_verifier");
    expect(identifiantEcran(l[2])).toBe("M2-E3");
  });
});

describe("durée calculée à partir des écrans", () => {
  it("lecture à la vitesse réglée + temps de l'activité + média", () => {
    const c = { contenu: "mot ".repeat(100), reponses: "mot ".repeat(100), type_activite: "cas_decisions" as const, duree_media_min: 2 };
    expect(compterMots("L’apprenant décide : go / no-go, 3 critères.")).toBe(6);
    expect(dureeEcran(c, 200)).toBeCloseTo(1 + 4 + 2);
    expect(dureeEcran(c, 100)).toBeCloseTo(2 + 4 + 2);
  });

  it("par module et au total", () => {
    const { ecrans } = base();
    const d = durees(ecrans, 200);
    expect([...d.parModule.keys()]).toEqual([1, 2]);
    expect(d.total).toBeCloseTo([...d.parModule.values()].reduce((a, b) => a + b, 0));
  });
});

describe("couverture et contrôles", () => {
  it("le storyboard simulé n'a aucun point bloquant", () => {
    const { modules, ecrans } = base();
    expect(bloquants(controles(modules, ecrans))).toEqual([]);
    const cov = couverture(OBJECTIFS, ecrans);
    expect(cov.every((c) => c.travaille && c.evalue)).toBe(true);
    expect(cov[1]).toMatchObject({ numero: 2, formative: 1, finale: 1, ecrans: ["M1-E5", "M2-E5"] });
  });

  it("bloquant : séquence e-learning sans écran, objectif non évalué, contenu vide", () => {
    const { modules, ecrans } = base();
    const sansS4 = ecrans.map((e) => (e.contenu.sequence === 4 ? { ...e, contenu: { ...e.contenu, sequence: 1 } } : e));
    expect(controles(modules, sansS4).map((c) => c.message)).toContain("La séquence S4, décidée en e-learning, n’a aucun écran.");
    const sansEval3 = ecrans.map((e) => (e.contenu.objectif === 3 ? { ...e, contenu: { ...e.contenu, evaluation: "aucune" as const } } : e));
    expect(bloquants(controles(modules, sansEval3)).map((c) => c.message)).toContain("L’objectif 3 n’est évalué par aucun écran (formative ou finale).");
    const vide = ecrans.map((e, i) => (i === 0 ? { ...e, contenu: { ...e.contenu, contenu: " " } } : e));
    expect(bloquants(controles(modules, vide))[0]).toMatchObject({ ecran: "M1-E1", message: "M1-E1 : contenu vide." });
  });

  it("un objectif non atteignable à distance ne bloque pas", () => {
    const { modules, ecrans } = base();
    const sans3 = ecrans.filter((e) => e.contenu.objectif !== 3);
    const bilan = [{ numero: 3, atteignable_distance: false, commentaire: "Demande un groupe", temps_synchrone: "Classe virtuelle 1 h" }];
    expect(bloquants(controlesStoryboard({ objectifs: OBJECTIFS, bilan, lignes: LIGNES, modules, ecrans: sans3, motsParMinute: 200, dureeVisee: null }))).toEqual([]);
    expect(couverture(OBJECTIFS, sans3, bilan)[2]).toMatchObject({ distance: false, temps_synchrone: "Classe virtuelle 1 h" });
  });

  it("avertissements : même activité trois fois, fin sans synthèse, points ouverts, écart de durée", () => {
    const { modules, ecrans } = base();
    const m1 = ecrans.filter((e) => e.module === 1).map((e) => ({ ...e, contenu: { ...e.contenu, type_activite: "qcm" as const } }));
    const messages = controles(
      [modules[0], { ...modules[1], rappel_actif: "" }],
      [...m1, ...ecrans.filter((e) => e.module === 2)],
      200,
    ).filter((c) => c.niveau === "avertissement").map((c) => c.message);
    expect(messages).toContain("Module 1 : trois écrans de suite du même type d’activité (M1-E1 à M1-E3).");
    expect(messages).toContain("Module 1 : ne se termine pas par une synthèse « À retenir ».");
    expect(messages.some((m) => m.includes("rappel actif"))).toBe(false); // plan classique : pas d'écran de rappel
    expect(messages).toContain("1 point(s) « à vérifier » encore ouverts (à lever avant l’export).");
    expect(messages.some((m) => m.startsWith("Durée calculée") && m.includes("sous la durée visée"))).toBe(true);
  });

  it("un point vérifié par une personne n'est plus ouvert ; un écran hors séquence e-learning est signalé", () => {
    const { modules, ecrans } = base();
    const leves = ecrans.map((e) => ({ ...e, a_verifier: e.a_verifier.map((p) => ({ ...p, leve_par: "Camille", leve_le: "2026-12-17T10:00:00Z" })) }));
    expect(controles(modules, leves).some((c) => c.message.includes("à vérifier"))).toBe(false);
    const hors = leves.map((e, i) => (i === 2 ? { ...e, contenu: { ...e.contenu, sequence: 3 } } : e));
    expect(controles(modules, hors).map((c) => c.message)).toContain("M1-E3 : rattaché à S3, qui n’est pas décidée en e-learning.");
  });

  it("sans écrans : bloquant", () => {
    expect(bloquants(controles([], []))).toHaveLength(1);
  });
});

describe("tâche longue relayée", () => {
  it("reste « en cours » tant qu'elle donne signe de vie", () => {
    const t = Date.parse("2026-12-17T10:00:00Z");
    const g: Generation = { tache: "storyboard", libelle: "Storyboard", statut: "en_cours", debut: "2026-12-17T09:40:00Z" };
    expect(tacheEnCours(g, t)).toBe(false);
    expect(tacheEnCours({ ...g, maj: "2026-12-17T09:58:00Z" }, t)).toBe(true);
  });
});
