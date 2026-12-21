import { describe, expect, it } from "vitest";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { lignesSimples, lireReglagesModule, estSimple } from "@/lib/elearning/simple";
import { verifierEcrans, verifierScenario } from "@/lib/elearning/storyboard";
import { contexteSimple, messageScenarioSimple } from "@/lib/elearning/prompts";
import { blocsADetailler, fusionnerDetail } from "@/lib/deroule/detail";
import { demandeDetail, REGLES_DETAIL } from "@/lib/ia/detailler-deroule";
import { ETAPES } from "@/lib/pipeline/etapes";
import { storyboardSimule } from "./fixtures/storyboard";

const FICHE = { ...FICHE_IA_300, duree_jours: 1 };
const DEROULE = derouleDeDepart(FICHE, "IA");

describe("mode simple : réglages et lignes", () => {
  it("lit le mode et la source ; tout le reste est le mode avancé", () => {
    expect(lireReglagesModule({})).toEqual({});
    expect(lireReglagesModule(null)).toEqual({});
    expect(lireReglagesModule({ mode: "avance" })).toEqual({});
    expect(lireReglagesModule({ mode: "simple" })).toEqual({ mode: "simple", source: { type: "deroule" } });
    expect(lireReglagesModule({ mode: "simple", source: { type: "support", fichier_id: "f1", nom: "cours.pptx" } }))
      .toEqual({ mode: "simple", source: { type: "support", fichier_id: "f1", nom: "cours.pptx" } });
    expect(estSimple({ reglages: { mode: "simple" } })).toBe(true);
    expect(estSimple({ reglages: {} })).toBe(false);
  });

  it("à partir du déroulé : les séquences des modules passent en e-learning, le J-3 reste dehors", () => {
    const l = lignesSimples({ type: "deroule" }, DEROULE);
    expect(l[0]).toMatchObject({ ordre: 1, bloc_titre: "JOUR J - 3 jours", decision: "presentiel" });
    expect(l.filter((x) => x.decision === "elearning").length).toBe(l.length - 1);
    expect(l.every((x) => !x.modifie_main && x.duree_elearning_min === 0)).toBe(true);
  });

  it("à partir d'un support : une seule séquence S1, le support", () => {
    const l = lignesSimples({ type: "support", fichier_id: "f1", nom: "Cours IA.pptx" }, DEROULE);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ ordre: 1, decision: "elearning", objectif: "Support de cours « Cours IA.pptx »" });
  });
});

describe("mode simple : garde-fous souples", () => {
  const lignes = [{ ordre: 1, decision: "elearning" as const }];
  it("corrige les séquences et objectifs inconnus au lieu d'échouer", () => {
    const { scenario, ecrans } = storyboardSimule([7, 8], 3);
    expect(() => verifierScenario(scenario, lignes, 3)).toThrow(/Séquences inconnues/);
    const s = verifierScenario({ ...scenario, modules: scenario.modules.map((m) => ({ ...m, objectifs: [1, 9] })) }, lignes, 3, { souple: true });
    expect(s.modules.every((m) => m.sequences.join() === "1" && m.objectifs.join() === "1")).toBe(true);
    expect(() => verifierEcrans(ecrans[0], lignes, 3)).toThrow(/séquences inconnues/);
    const e = verifierEcrans(ecrans[0].map((x) => ({ ...x, objectif: 12 })), lignes, 3, { souple: true });
    expect(e.every((x) => x.sequence === 1 && x.objectif === 3)).toBe(true);
  });
});

describe("mode simple : consignes", () => {
  it("le support est LA source ; pas d'interface de produit inventée ; 3 à 5 chapitres", () => {
    const c = contexteSimple({ titre: FICHE.titre, objectifs: FICHE.objectifs, fiche: FICHE, deroule: DEROULE, source: { origine: "support", support: "<support_formateur>Diapo 1</support_formateur>" } });
    expect(c).toContain("<support_formateur>Diapo 1</support_formateur>");
    expect(c).toContain("FIDÉLITÉ À LA SOURCE");
    expect(c).toMatch(/Ne décris jamais l’écran, les menus ou les réglages d’un logiciel/);
    expect(c).not.toContain("<deroule");
    expect(messageScenarioSimple(3, "support", [1])).toMatch(/3 à 5 chapitres[\s\S]*\[1\]/);
  });

  it("à partir du déroulé : les séquences numérotées sont dans la source", () => {
    const c = contexteSimple({ titre: FICHE.titre, objectifs: FICHE.objectifs, fiche: FICHE, deroule: DEROULE, source: { origine: "deroule" } });
    expect(c).toContain("### S2 —");
    expect(messageScenarioSimple(3, "deroule", [2, 3])).toContain("S2, S3");
  });
});

describe("détailler le déroulé", () => {
  it("ne garde que le texte : horaires, durées et objectifs inchangés ; pauses et séquences inconnues ignorées", () => {
    const b = blocsADetailler(DEROULE)[1];
    const avant = DEROULE.blocs[b].lignes[1];
    const { deroule, detaillees } = fusionnerDetail(DEROULE, b, {
      sequences: [
        { numero: 2, sous_objectifs: "Identifier les trois familles de modèles", methodes: "Apport puis atelier en binôme (20 min) : classer 6 cas", contenus: "Modèle de langage : définition\\nErreur fréquente : confondre…", ressources: "", evaluation: "Classement corrigé collectivement" },
        { numero: 99, sous_objectifs: "x", methodes: "x", contenus: "x", ressources: "x", evaluation: "x" },
      ],
    });
    expect(detaillees).toBe(1);
    const apres = deroule.blocs[b].lignes[1];
    expect(apres).toMatchObject({ horaire: avant.horaire, duree_heures: avant.duree_heures, objectif_general: avant.objectif_general, ressources: avant.ressources });
    expect(apres.contenus).toContain("Modèle de langage");
    expect(DEROULE.blocs[b].lignes[1]).toEqual(avant); // l'original n'est pas modifié
    const pause = { ...DEROULE, blocs: [{ titre: "B", type: "module" as const, lignes: [{ ...avant, objectif_general: "Pause déjeuner" }] }] };
    expect(blocsADetailler(pause)).toEqual([]);
    expect(fusionnerDetail(pause, 0, { sequences: [{ numero: 1, sous_objectifs: "x", methodes: "x", contenus: "x", ressources: "x", evaluation: "x" }] }).detaillees).toBe(0);
  });

  it("consignes : notions concrètes, consignes d'exercice, rien d'inventé ; la conception guidée l'exige aussi", () => {
    expect(REGLES_DETAIL).toMatch(/jamais un intitulé creux/i);
    expect(REGLES_DETAIL).toContain("via partenaire / site employeur");
    expect(REGLES_DETAIL).toContain("argent public");
    expect(demandeDetail(DEROULE, 1)).toMatch(/Séquence 1 \(09h00/);
    expect(ETAPES.find((e) => e.code === "PROMPT15")!.brouillon).toMatch(/notions réellement enseignées/);
  });
});

describe("production : format d'activité assez petit pour l'API", () => {
  it("un lot ne mélange pas plus de trois formes, dans l'ordre des écrans", async () => {
    const { lotsParForme } = await import("@/lib/elearning/activites");
    const e = (ordre: number, g: string) => ({ ordre, genres: [g] });
    const lots = lotsParForme([e(1, "information"), e(2, "cours"), e(3, "cours"), e(4, "qcm"), e(5, "information"), e(6, "branches"), e(7, "tri")]);
    expect(lots.map((l) => l.map((x) => x.ordre))).toEqual([[1, 2, 3, 4, 5], [6, 7]]);
    expect(lotsParForme([])).toEqual([]);
  });

  it("le format limité aux formes demandées est bien plus petit que celui des 14 formes", async () => {
    const z = await import("zod/v4");
    const { schemaProductionModule, ProductionModuleIA, schemaActivite } = await import("@/lib/elearning/activites");
    const taille = (s: unknown) => JSON.stringify(z.toJSONSchema(s as never)).length;
    const plan = taille(schemaProductionModule(["information", "cours", "qcm"]));
    expect(plan).toBeLessThan(taille(ProductionModuleIA) / 2);
    expect(schemaActivite(["qcm"]).safeParse({ genre: "information", points_cles: [], a_retenir: "" }).success).toBe(false);
  });
});
