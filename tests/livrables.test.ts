// Livrables d'une formation sans base : plan tiré du déroulé, longueur selon la durée,
// consignes envoyées au modèle, fiche mémo et exercices au format Word, fichiers déposés.
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { planLivrable } from "@/lib/livrables/plan";
import { ciblesDiapos, ciblesExercices, SCHEMAS_PARTIE } from "@/lib/livrables/schemas";
import { messagePartie, SYSTEME_LIVRABLES } from "@/lib/livrables/prompts";
import { exercicesVersDocx, memoVersDocx } from "@/lib/export/livrables-docx";
import { nomFichierValide, tailleLisible } from "@/lib/livrables/fichiers";
import { MEMO, PARTIE_EXERCICES, PARTIE_SUPPORT } from "./fixtures/livrables";

const mentions = { contact: "Nous contacter : executive-education@esme.fr", referente_handicap: "Aude Bosvieux", contact_handicap: "aude.bosvieux@esme.fr", nda: "11941432494", nda_mention: "Cet enregistrement ne vaut pas agrément de l'État" };
const texteDocx = async (b: Buffer) => (await (await JSZip.loadAsync(b)).file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, "");

describe("plan des livrables", () => {
  const deroule = derouleDeDepart(FICHE_IA_300, "IA");

  it("une partie par module, avec ses objectifs et contenus ; la longueur suit la durée", () => {
    const plan = planLivrable(deroule, "support");
    const modules = deroule.blocs.filter((b) => b.type === "module");
    expect(plan.map((p) => p.titre)).toEqual(modules.map((m) => m.titre));
    expect(plan.reduce((s, p) => s + p.duree_heures, 0)).toBe(FICHE_IA_300.duree_jours * 7);
    expect(plan.every((p) => p.contenus.length > 0 && p.objectifs.length > 0)).toBe(true);
    expect(plan[0].cible).toBe(ciblesDiapos(plan[0].duree_heures));
    expect(planLivrable(deroule, "exercices")[0].cible).toBe(ciblesExercices(plan[0].duree_heures));
    const memo = planLivrable(deroule, "memo");
    expect(memo).toHaveLength(1);
    expect(memo[0].duree_heures).toBe(FICHE_IA_300.duree_jours * 7);
  });

  it("environ 9 diapositives et 1 exercice par heure, dans des bornes raisonnables", () => {
    expect(ciblesDiapos(3.5)).toBe(32);
    expect(ciblesDiapos(0.5)).toBe(12);
    expect(ciblesDiapos(7)).toBe(40);
    expect(ciblesExercices(3.5)).toBe(4);
    expect(ciblesExercices(1)).toBe(2);
  });

  it("met la formation en cache et rappelle les règles ESME", () => {
    const plan = planLivrable(deroule, "support");
    const c = messagePartie({ fiche: FICHE_IA_300, reference: "IA 300", plan, index: 0, type: "support" });
    expect(c[0].cache_control).toEqual({ type: "ephemeral" });
    expect(c[0].text).toContain(FICHE_IA_300.titre);
    expect(c.at(-1)!.text).toContain(`module 1 sur ${plan.length}`);
    expect(SYSTEME_LIVRABLES.at(-1)!.cache_control).toEqual({ type: "ephemeral" });
    expect(SYSTEME_LIVRABLES.map((b) => b.text).join("")).toContain("via partenaire / site employeur");
  });

  it("valide les sorties attendues du modèle", () => {
    expect(SCHEMAS_PARTIE.support.safeParse(PARTIE_SUPPORT).success).toBe(true);
    expect(SCHEMAS_PARTIE.memo.safeParse(MEMO).success).toBe(true);
    expect(SCHEMAS_PARTIE.exercices.safeParse(PARTIE_EXERCICES).success).toBe(true);
    expect(SCHEMAS_PARTIE.support.safeParse({ titre: "x" }).success).toBe(false);
  });
});

describe("exports Word des livrables", () => {
  it("fiche mémo : rubriques, glossaire et mentions ESME", async () => {
    const t = await texteDocx(await memoVersDocx(MEMO, { titre: "Prompt engineering", reference: "IA 300", mentions }));
    expect(t).toContain(MEMO.titre);
    expect(t).toContain("Comment fonctionne l’outil");
    expect(t).toContain(MEMO.glossaire[0].terme);
  });

  it("exercices : énoncés par module puis corrigés réservés au formateur", async () => {
    const t = await texteDocx(await exercicesVersDocx([PARTIE_EXERCICES, PARTIE_EXERCICES], { titre: "Prompt engineering", reference: "IA 300", mentions }));
    expect(t).toContain("Du prompt vague au prompt structuré");
    expect(t.indexOf("Corrigés")).toBeGreaterThan(t.indexOf("Repérer les erreurs d’une réponse"));
  });
});

describe("fichiers déposés", () => {
  it("accepte les formats de cours, refuse le reste", () => {
    expect(nomFichierValide("Support v2.pptx")).toBe(true);
    expect(nomFichierValide("Déroulé.xlsx")).toBe(true);
    expect(nomFichierValide("script.exe")).toBe(false);
    expect(nomFichierValide("../x.pdf")).toBe(false);
    expect(tailleLisible(2_500_000)).toBe("2,4 Mo");
  });
});
