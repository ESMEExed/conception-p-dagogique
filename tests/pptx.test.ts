import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { dispositionRecto, ficheVersPptx } from "@/lib/export/pptx";
import { FICHE_IA_300, FICHE_SOFT_300 } from "@/lib/fiche/exemples";

const mentions = {
  contact: "Nous contacter : 01 56 20 62 04 – executive-education@esme.fr",
  referente_handicap: "Aude Bosvieux",
  contact_handicap: "aude.bosvieux@esme.fr",
  nda: "11941432494",
  nda_mention: "Cet enregistrement ne vaut pas agrément de l'État",
};

async function ouvrir(octets: Buffer) {
  const zip = await JSZip.loadAsync(octets);
  const texte = (xml: string) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("\n");
  return {
    zip,
    recto: await zip.file("ppt/slides/slide1.xml")!.async("string"),
    verso: await zip.file("ppt/slides/slide2.xml")!.async("string"),
    rels: await zip.file("ppt/slides/_rels/slide1.xml.rels")!.async("string"),
    texte,
  };
}

describe("export PowerPoint (modèle « Fiche Prog »)", () => {
  it("remplit les zones du modèle avec la fiche et les mentions obligatoires", async () => {
    const { recto, verso, texte } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions, "2026-08-10T09:00:00Z"));
    const r = texte(recto);
    const v = texte(verso);
    expect(r).toContain(FICHE_IA_300.titre);
    expect(r).toContain("Réf : IA 300");
    expect(r).toContain(FICHE_IA_300.objectifs[0]);
    expect(r).toContain("Quiz d’auto-positionnement initial");
    expect(r).toContain("La formation repose sur une pédagogie active et expérientielle, combinant :");
    expect(r).toContain("Tarif communiqué sur demande à executive-education@esme.fr");
    // aucun reste du modèle SOFT 300
    expect(r).not.toContain("La communication au service du changement");
    expect(v).not.toContain("Création du mur des attentes");
    expect(v).toContain("Évaluation individuelle finale des acquis");
    expect(v).toContain("NDA 11941432494");
    expect(v).toContain("Aude Bosvieux");
    expect(v).toContain("Dernière mise à jour 10/08/2026");
    expect(v).toContain(FICHE_IA_300.programme[0].titre);
    // les rubriques du modèle restent en place
    for (const rubrique of ["OBJECTIFS", "PUBLIC CONCERNÉ", "PRÉREQUIS", "MÉTHODES ET MOYENS PÉDAGOGIQUES"]) expect(r).toContain(rubrique);
    for (const rubrique of ["Programme", "Accessibilité", "Infos Utiles", "Adresse"]) expect(v).toContain(rubrique);
  });

  it("échappe les caractères XML et garde des diapositives bien formées", async () => {
    const fiche = { ...FICHE_SOFT_300, titre: "R&D <pilote> \"test\"" };
    const { recto, verso } = await ouvrir(await ficheVersPptx(fiche, null, mentions));
    expect(recto).toContain("R&amp;D &lt;pilote&gt; &quot;test&quot;");
    expect(recto).toContain("Réf : à attribuer");
    for (const xml of [recto, verso]) {
      expect((xml.match(/<p:sp>/g) ?? []).length).toBe((xml.match(/<\/p:sp>/g) ?? []).length);
      expect((xml.match(/<a:p>/g) ?? []).length).toBe((xml.match(/<\/a:p>/g) ?? []).length);
    }
  });

  it("prend le recto du domaine de la formation", async () => {
    expect(dispositionRecto("IA")).toBe(2);
    expect(dispositionRecto("CYB")).toBe(4);
    expect(dispositionRecto("HT")).toBe(7);
    expect(dispositionRecto("SOFT")).toBe(1);
    const { rels } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    expect(rels).toContain("slideLayout2.xml");
  });

  it("réduit le texte d'un long programme au lieu de le laisser déborder", async () => {
    const long = {
      ...FICHE_IA_300,
      programme: Array.from({ length: 6 }, (_, i) => ({
        titre: `Séquence ${i + 1}`,
        intro: "",
        points: Array.from({ length: 9 }, (_, j) => ({ label: "", texte: `Point ${j + 1} de la séquence, formulé sur une ligne assez longue pour passer à la ligne` })),
      })),
    };
    const { verso } = await ouvrir(await ficheVersPptx(long, "IA 300", mentions));
    expect(verso).toMatch(/<a:normAutofit fontScale="\d+"/);
  });

  it("ne contient aucune métadonnée personnelle du modèle", async () => {
    const { zip } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    const noms = Object.keys(zip.files);
    expect(noms.some((n) => n.startsWith("customXml/") || n.includes("changesInfos") || n.endsWith("authors.xml"))).toBe(false);
    const core = await zip.file("docProps/core.xml")!.async("string");
    expect(core).toContain("<dc:creator>ESME Executive Education</dc:creator>");
    expect(core).toContain("<dc:title>IA 300 ");
  });
});
