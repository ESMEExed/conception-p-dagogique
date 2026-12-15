// Déroulé de départ construit sans IA à partir de la fiche : format type ESME et contrôles du pipeline.
import { describe, expect, it } from "vitest";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import type { Fiche } from "@/lib/fiche/schema";
import { heuresDe } from "@/lib/fiche/regles";
import { controlerDeroule, dureeModules } from "@/lib/pipeline/controles";
import { derouleDeDepart, repartir, sequencesParModule } from "@/lib/pipeline/deroule-depart";

const controle = (f: Fiche, thematique: string | null = "IA") =>
  controlerDeroule(derouleDeDepart(f, thematique), {
    duree_heures: heuresDe(f.duree_jours),
    duree_jours: f.duree_jours,
    nb_objectifs: f.objectifs.length,
    thematique,
  });

const section = (titre: string, n: number) => ({
  titre,
  intro: "",
  points: Array.from({ length: n }, (_, i) => ({ label: i === 0 ? "Cas pratique" : "", texte: `${titre} point ${i + 1}` })),
});

describe("déroulé de départ", () => {
  it("respecte le format type ESME et passe les contrôles du pipeline", () => {
    const d = derouleDeDepart(FICHE_IA_300, "IA");
    expect(d.blocs[0]).toMatchObject({ titre: "JOUR J - 3 jours", type: "avant" });
    expect(d.blocs[1].titre).toBe("Jour 1 - Module 1 (1ère demi-journée)");
    expect(dureeModules(d)).toBe(heuresDe(FICHE_IA_300.duree_jours));
    expect(controle(FICHE_IA_300).erreurs).toEqual([]);
  });

  it.each([0.5, 1, 1.5, 2, 3, 4])("tombe juste sur %s jour(s), un module par demi-journée", (jours) => {
    const f: Fiche = { ...FICHE_IA_300, duree_jours: jours, programme: [section("A", 3), section("B", 1)] };
    const d = derouleDeDepart(f, "IA");
    const modules = d.blocs.filter((b) => b.type === "module");
    expect(modules).toHaveLength(Math.round(jours * 2));
    expect(dureeModules(d)).toBe(heuresDe(jours));
    const c = controle(f);
    expect(c.erreurs).toEqual([]);
    expect(c.alertes).toEqual([]);
  });

  it("horodate les demi-journées (9 h et 13 h 30) et finit par les acquis et la satisfaction", () => {
    const d = derouleDeDepart({ ...FICHE_IA_300, duree_jours: 1 }, "IA");
    const [matin, aprem] = d.blocs.filter((b) => b.type === "module");
    expect(matin.lignes[0].horaire).toBe("09h00 - 09h30");
    expect(matin.lignes.at(-1)!.horaire.endsWith("12h30")).toBe(true);
    expect(aprem.lignes[0].horaire.startsWith("13h30")).toBe(true);
    expect(aprem.lignes.at(-1)!.evaluation).toMatch(/acquis[\s\S]*satisfaction/);
  });

  it("reprend les objectifs et le programme de la fiche, et repère les ateliers", () => {
    const d = derouleDeDepart(FICHE_IA_300, "IA");
    const texte = JSON.stringify(d);
    for (const o of FICHE_IA_300.objectifs) expect(texte).toContain(o);
    for (const s of FICHE_IA_300.programme) expect(texte).toContain(s.titre);
  });

  it("scinde les sections quand il y a moins de sections que de demi-journées", () => {
    const groupes = sequencesParModule([section("Unique", 6)], 4);
    expect(groupes).toHaveLength(4);
    expect(groupes.every((g) => g.length > 0)).toBe(true);
    expect(sequencesParModule([], 2).every((g) => g.length > 0)).toBe(true);
  });

  it("répartit en groupes consécutifs équilibrés", () => {
    expect(repartir([1, 2, 3, 4, 5], 2)).toEqual([[1, 2, 3], [4, 5]]);
  });

  it("signale l'accès aux équipements via partenaire hors fabrication additive", () => {
    const f: Fiche = { ...FICHE_IA_300, titre: "Programmer un robot industriel", plateau_technique: { necessaire: true, mention: "" } };
    expect(JSON.stringify(derouleDeDepart(f, "IA"))).toMatch(/via partenaire \/ site employeur/);
  });
});

describe("séquences longues", () => {
  it("alternent apports puis mise en pratique", () => {
    const f: Fiche = { ...FICHE_IA_300, duree_jours: 1, programme: [section("Seule", 1)] };
    const lignes = derouleDeDepart(f, "IA").blocs[1].lignes;
    expect(lignes.some((l) => l.contenus.startsWith("Mise en pratique – "))).toBe(true);
    expect(lignes.every((l) => l.duree_heures < 2)).toBe(true);
    expect(controle(f).erreurs).toEqual([]);
  });
});
