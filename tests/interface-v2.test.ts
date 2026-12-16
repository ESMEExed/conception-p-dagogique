// Nouveautés de l'interface : tableau de bord analytique, diaporama, déroulé modifiable, cours à partir de notes.
import { describe, expect, it } from "vitest";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { planLivrable } from "@/lib/livrables/plan";
import { messagePartie } from "@/lib/livrables/prompts";
import { lireSupport } from "@/lib/livrables/source";
import { LIBELLES_MODE, MODES_SOURCE } from "@/lib/livrables/modes";
import { debutSemaine, depuisSemaines, parSemaine, repartition, tendance, trace } from "@/lib/analytique";
import { diaposDuSupport } from "@/lib/livrables/diapos-ecran";
import { appliquerOperation, LIGNE_VIDE } from "@/lib/deroule/deroule";
import { messageSequence } from "@/lib/ia/reformuler-sequence";
import { PARTIE_SUPPORT } from "./fixtures/livrables";

describe("tableau de bord analytique", () => {
  const maintenant = new Date("2026-12-16T10:00:00Z"); // un mercredi
  it("ramène une date au lundi de sa semaine", () => {
    expect(debutSemaine(maintenant).toISOString()).toBe("2026-12-14T00:00:00.000Z");
    expect(depuisSemaines(2, maintenant)).toBe("2026-12-07T00:00:00.000Z");
  });
  it("compte les créations par semaine, la plus ancienne en premier, en ignorant le hors-période", () => {
    const s = parSemaine(["2026-12-15", "2026-12-14T08:00:00Z", "2026-12-08", "2026-01-01"], 3, maintenant);
    expect(s.map((x) => x.n)).toEqual([0, 1, 2]);
    expect(s[0].debut.toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });
  it("calcule la tendance et la répartition avec « Autres »", () => {
    expect(tendance([1, 1, 2, 2])).toBe(100);
    expect(tendance([0, 0, 3, 1])).toBeNull();
    const r = repartition(["a", "a", "a", "b", "b", "c", "d"], (x) => x, 3);
    expect(r).toEqual([{ cle: "a", n: 3 }, { cle: "b", n: 2 }, { cle: "Autres", n: 2 }]);
  });
  it("trace une courbe dans la boîte, le maximum en haut", () => {
    const t = trace([0, 5, 10], 100, 50, 0);
    expect(t.points).toEqual([[0, 50], [50, 25], [100, 0]]);
    expect(t.ligne.startsWith("M0.0,50.0")).toBe(true);
    expect(t.aire.endsWith("Z")).toBe(true);
    expect(trace([], 10, 10).ligne).toBe("");
  });
});

describe("diaporama du support généré", () => {
  it("suit le découpage du PowerPoint : couverture, sommaire, intercalaire, contenus, clôture", () => {
    const d = diaposDuSupport("Titre", "IA 300", [PARTIE_SUPPORT]);
    expect(d[0]).toMatchObject({ genre: "couverture", surtitre: "IA 300 · Support de cours" });
    expect(d[1].titre).toBe("Sommaire");
    expect(d[2]).toMatchObject({ genre: "intercalaire", titre: PARTIE_SUPPORT.titre, surtitre: "Module 1" });
    expect(d.length).toBe(PARTIE_SUPPORT.diapositives.length + 4);
    expect(d.at(-1)!.genre).toBe("cloture");
    expect(d[3].notes).toBe(PARTIE_SUPPORT.diapositives[0].notes);
  });
});

describe("déroulé modifiable", () => {
  const d = derouleDeDepart(FICHE_IA_300, "IA");
  it("remplace, ajoute, supprime une séquence et change l'objectif, sans toucher à l'original", () => {
    const n = d.blocs[1].lignes.length;
    const ajoute = appliquerOperation(d, { op: "ajouter", bloc: 1, apres: 0 });
    expect(ajoute.blocs[1].lignes).toHaveLength(n + 1);
    expect(ajoute.blocs[1].lignes[1]).toEqual(LIGNE_VIDE);
    expect(d.blocs[1].lignes).toHaveLength(n);
    const remplace = appliquerOperation(d, { op: "remplacer", bloc: 1, ligne: 0, valeur: { ...d.blocs[1].lignes[0], objectif_general: "Nouveau" } });
    expect(remplace.blocs[1].lignes[0].objectif_general).toBe("Nouveau");
    expect(appliquerOperation(d, { op: "supprimer", bloc: 1, ligne: 0 }).blocs[1].lignes).toHaveLength(n - 1);
    expect(appliquerOperation(d, { op: "objectif", valeur: "  Cap  " }).objectif_strategique).toBe("Cap");
  });
  it("refuse les opérations impossibles", () => {
    expect(() => appliquerOperation(d, { op: "supprimer", bloc: 99, ligne: 0 })).toThrow(/Bloc introuvable/);
    expect(() => appliquerOperation(d, { op: "remplacer", bloc: 1, ligne: 99, valeur: LIGNE_VIDE })).toThrow(/Séquence introuvable/);
    const seul = { ...d, blocs: [{ ...d.blocs[1], lignes: [d.blocs[1].lignes[0]] }] };
    expect(() => appliquerOperation(seul, { op: "supprimer", bloc: 0, ligne: 0 })).toThrow(/au moins une séquence/);
  });
  it("donne à l'IA la fiche, le déroulé et la séquence visée", () => {
    const m = messageSequence(FICHE_IA_300, d, 1, 0, "Reformule");
    expect(m).toContain(FICHE_IA_300.titre);
    expect(m).toContain(d.blocs[1].lignes[0].objectif_general);
    expect(m).toContain("Reformule");
  });
});

describe("charger un cours ou des notes", () => {
  it("propose trois traitements", () => {
    expect(MODES_SOURCE).toEqual(["reprise", "etoffer", "notes"]);
    expect(LIBELLES_MODE.reprise).toBe("Mettre au format ESME");
    expect(LIBELLES_MODE.notes).toBe("Créer un vrai support à partir de mes notes");
  });
  it("lit des notes en texte et demande un vrai support complet", async () => {
    const texte = "\uFEFFPlan du cours\n\n# Introduction\nIdée 1 : prompt\n\n# Cas pratique\nAtelier mails clients";
    const { diapos } = await lireSupport("notes.md", new TextEncoder().encode(texte));
    expect(diapos.length).toBeGreaterThan(0);
    expect(diapos.map((x) => x.texte).join(" ")).toContain("Atelier mails clients");
    expect(diapos[0].texte.startsWith("\uFEFF")).toBe(false);
    const plan = planLivrable(derouleDeDepart(FICHE_IA_300, "IA"), "support");
    const m = messagePartie({ fiche: FICHE_IA_300, reference: "IA 300", plan, index: 0, type: "support", source: { fichier_id: "x", nom: "notes.md", mode: "notes", diapos } });
    expect(m[1].text).toContain("vrai support à partir des notes");
  });
});
