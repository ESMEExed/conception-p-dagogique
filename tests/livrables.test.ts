// Livrables d'une formation sans base : plan tiré du déroulé, longueur selon la durée,
// consignes envoyées au modèle, fiche mémo et exercices au format Word, fichiers déposés.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { planLivrable } from "@/lib/livrables/plan";
import { ciblesDiapos, ciblesExercices, SCHEMAS_PARTIE } from "@/lib/livrables/schemas";
import { messagePartie, SYSTEME_LIVRABLES } from "@/lib/livrables/prompts";
import { exercicesVersDocx, memoVersDocx } from "@/lib/export/livrables-docx";
import { nomFichierValide, tailleLisible } from "@/lib/livrables/fichiers";
import { MEMO, PARTIE_EXERCICES, PARTIE_SUPPORT } from "./fixtures/livrables";
import { lireSupport, texteSource } from "@/lib/livrables/source";
import { supportFormateurPptx } from "./fixtures/support-formateur";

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

describe("support du formateur", () => {
  it("lit un PowerPoint diapositive par diapositive, avec les notes, dans l'ordre", async () => {
    const { diapos, tronque } = await lireSupport("Support formateur.pptx", new Uint8Array(await supportFormateurPptx()));
    expect(tronque).toBe(false);
    expect(diapos.map((d) => d.numero)).toEqual([1, 2, 3]);
    expect(diapos[1].texte).toBe(["La méthode RCTF", "Rôle", "Contexte", "Tâche", "Format"].join("\n"));
    expect(diapos[2].texte).toContain("Atelier & cas pratique");
    expect(diapos[0].notes).toBe("Demander au groupe ses usages actuels.");
    expect(diapos[2].notes).toBe("");
  });

  it("lit un PDF page par page et refuse les formats non lisibles", async () => {
    const pdf = readFileSync("sources/Signature pedagogique ESME Executive Education v2.pdf");
    const { diapos } = await lireSupport("support.pdf", new Uint8Array(pdf));
    expect(diapos.length).toBeGreaterThan(0);
    expect(diapos.map((d) => d.texte).join(" ")).toMatch(/Maîtrise|Terrain/);
    await expect(lireSupport("support.ppt", new Uint8Array([1, 2]))).rejects.toThrow(/PowerPoint \(\.pptx\), PDF, Word \(\.docx\) ou texte/);
    await expect(lireSupport("vide.pptx", new Uint8Array([1, 2, 3]))).rejects.toThrow(/Lecture du support impossible/);
  });

  it("met le support en cache avec la formation et donne la consigne du mode choisi", async () => {
    const deroule = derouleDeDepart(FICHE_IA_300, "IA");
    const plan = planLivrable(deroule, "support");
    const { diapos } = await lireSupport("Support formateur.pptx", new Uint8Array(await supportFormateurPptx()));
    const source = { fichier_id: "x", nom: "Support formateur.pptx", mode: "reprise" as const, diapos };
    const reprise = messagePartie({ fiche: FICHE_IA_300, reference: "IA 300", plan, index: 0, type: "support", source });
    expect(reprise[0].cache_control).toEqual({ type: "ephemeral" });
    expect(reprise[0].text).toContain('<support_formateur fichier="Support formateur.pptx">');
    expect(reprise[0].text).toContain("[Notes du formateur] Montrer l'exemple du mail client.");
    expect(reprise[1].text).toContain("sans ajouter de notion nouvelle");
    expect(reprise[1].text).toContain(`${plan[0].cible} diapositives`);
    const etoffe = messagePartie({ fiche: FICHE_IA_300, reference: "IA 300", plan, index: 0, type: "support", source: { ...source, mode: "etoffer" } });
    expect(etoffe[1].text).toContain("étoffe-le jusqu’au nombre de diapositives demandé");
    expect(texteSource(source).split("--- Diapositive ou page").length - 1).toBe(3);
  });
});
