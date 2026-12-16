import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { blocsFiche, disposer, ficheVersPptx, hauteurTexte, lignesParagraphe } from "@/lib/export/pptx";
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
  const texte = (xml: string) => [...xml.matchAll(/<a:t(?: [^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("\n");
  return {
    zip,
    recto: await zip.file("ppt/slides/slide1.xml")!.async("string"),
    verso: await zip.file("ppt/slides/slide2.xml")!.async("string"),
    texte,
  };
}

/** Ordonnée (cm) de la forme nommée : son premier <a:off>. */
function ordonnee(xml: string, nom: string): number {
  const i = xml.indexOf(`name="${nom}"`);
  return Number(xml.slice(i).match(/<a:off x="-?\d+" y="(-?\d+)"/)![1]) / 360000;
}

describe("export PowerPoint (modèle « Fiche Prog » IA 100X21)", () => {
  it("remplit les blocs du modèle avec la fiche et les mentions obligatoires", async () => {
    const { recto, verso, texte } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions, "2026-08-10T09:00:00Z"));
    const r = texte(recto);
    const v = texte(verso);
    expect(r).toContain(FICHE_IA_300.titre);
    expect(r).toContain("Réf : IA 300");
    expect(r).toContain(FICHE_IA_300.objectif_general);
    expect(r).toContain(FICHE_IA_300.objectifs[0]);
    expect(r).toContain("Les objectifs opérationnels visés :");
    expect(r).toContain("½ journée (3,5 h)");
    expect(r).toContain("Tarif communiqué sur demande à executive-education@esme.fr");
    expect(r).toContain("Formateurs experts du domaine");
    expect(r).toContain("Maîtrise : ");
    // aucun texte du modèle d'origine
    expect(r + v).not.toMatch(/FORMAPELEC|Cachan|2700|Texte\n/);
    expect(v).toContain("IA 300 · " + FICHE_IA_300.titre);
    expect(v).toContain("En amont : ");
    expect(v).toContain("NDA 11941432494");
    expect(v).toContain("Référente handicap : ");
    expect(v).toContain("Aude Bosvieux – aude.bosvieux@esme.fr");
    expect(v).toContain("Mise à jour : août 2026");
    expect(v).toContain(FICHE_IA_300.programme[0].titre);
    expect(v).toContain("ESME, 65 bd de Brandebourg");
    for (const rubrique of ["Objectifs pédagogiques", "Public concerné", "Prérequis", "Méthodes pédagogiques", "Notre signature pédagogique", "Intervenants", "Tarif"]) {
      expect(r).toContain(rubrique);
    }
    for (const rubrique of ["Programme", "Accessibilité", "Modalités d’évaluation", "Modalités et délais d’accès", "Lieu"]) expect(v).toContain(rubrique);
  });

  it("reprend la mise en forme explicite du modèle (titres roses, texte 9 pt, puces roses)", async () => {
    const { recto } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    expect(recto).toContain('sz="1000" b="1" i="0" cap="all" spc="100"');
    expect(recto).toContain('<a:lnSpc><a:spcPts val="1150"/></a:lnSpc>');
    expect(recto).toMatch(/<a:buClr><a:schemeClr val="tx2"\/><\/a:buClr><a:buSzPct val="110000"\/>/);
  });

  it("affiche le bandeau de proposition et la suite de parcours seulement s'ils sont renseignés", async () => {
    const sans = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    expect(sans.recto).not.toContain("Bandeau proposition");
    expect(sans.verso).not.toContain("Suite de parcours");
    const fiche = {
      ...FICHE_IA_300,
      proposition: "« Cap IA » : des usages utiles et maîtrisés. Un parcours progressif sur vos cas réels.",
      suite_parcours: ["IA 310 : aller plus loin"],
      intervenants: "Formatrice experte en IA générative.",
    };
    const avec = await ouvrir(await ficheVersPptx(fiche, "IA 300", mentions));
    expect(avec.texte(avec.recto)).toContain("« Cap IA » : des usages utiles et maîtrisés. ");
    expect(avec.recto).toContain('b="1" i="1"');
    expect(avec.texte(avec.verso)).toContain("IA 310 : aller plus loin");
    expect(avec.texte(avec.recto)).toContain("Formatrice experte en IA générative.");
  });

  it("descend les blocs selon la longueur du texte, sans chevauchement", async () => {
    const { recto } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    const tops = ["Groupe 22", "Groupe 24", "Groupe 25", "Groupe 27", "Groupe 29", "Groupe extra1"].map((n) => ordonnee(recto, n));
    expect(tops[0]).toBeCloseTo(7.28, 2);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeGreaterThan(tops[i - 1] + 1);
    expect(ordonnee(recto, "Graphique 10")).toBeGreaterThan(ordonnee(recto, "Espace réservé du texte 2") + 1);
  });

  it("estime les lignes comme le modèle et réduit la police si une colonne déborde", () => {
    const ligne = { style: "texte" as const, runs: [{ texte: "Le format recommandé est une journée par domaine, précédée par la collecte de deux ou trois exemples de travail." }] };
    expect(lignesParagraphe(ligne, 6.0)).toBe(3); // 3 lignes dans le modèle
    expect(hauteurTexte([ligne], 6.51)).toBeGreaterThan(1.3);
    const enorme = Array.from({ length: 12 }, () => ({ paras: [ligne, ligne, ligne], decalage: 0.71 }));
    expect(disposer(enorme, 6.51, 7.28, 28.4, [0.27, 0.9]).echelle).toBeLessThan(1);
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
    // Police réduite dans le fichier lui-même (même rendu dans PowerPoint, Keynote, LibreOffice)
    const i = verso.indexOf('name="Espace réservé du texte 2"');
    const zone = verso.slice(i, verso.indexOf("</p:sp>", i));
    expect(zone).toContain("<a:noAutofit/>");
    const tailles = [...zone.matchAll(/ sz="(\d+)"/g)].map((m) => Number(m[1]));
    expect(Math.max(...tailles)).toBeLessThan(1000);
    expect(zone).not.toContain("normAutofit");
  });

  it("garde chaque cadre à sa place quand tout le texte est très long", async () => {
    const x3 = <T,>(l: T[]) => [...l, ...l, ...l];
    const long = {
      ...FICHE_IA_300,
      proposition: "Une accroche longue. ".repeat(30),
      prerequis: x3(FICHE_IA_300.prerequis),
      objectifs: x3(FICHE_IA_300.objectifs),
      methodes: x3(FICHE_IA_300.methodes),
      programme: x3(FICHE_IA_300.programme),
    };
    const d = blocsFiche(long, mentions).dispositions;
    for (const [col, fin] of [[d.gauche, 28.4], [d.droite, 28.4], [d.versoGauche, 27.3]] as const) {
      const der = col.places.at(-1)!;
      expect(der.texte + der.hauteur).toBeLessThanOrEqual(fin + 0.01);
    }
    expect(d.bandeau!.echelle).toBeLessThan(1);
    const { recto } = await ouvrir(await ficheVersPptx(long, "IA 300", mentions));
    // Le bandeau garde la hauteur du modèle (4,47 → 6,77 cm) : il ne recouvre pas les colonnes
    expect(ordonnee(recto, "Bandeau proposition")).toBeCloseTo(4.47, 2);
    const i = recto.indexOf('name="Bandeau proposition"');
    expect(Number(recto.slice(i).match(/<a:ext cx="\d+" cy="(\d+)"/)![1]) / 360000).toBeCloseTo(2.3, 2);
  });

  it("échappe les caractères XML et garde des diapositives bien formées", async () => {
    const fiche = { ...FICHE_SOFT_300, titre: "R&D <pilote> \"test\"" };
    const { recto, verso } = await ouvrir(await ficheVersPptx(fiche, null, mentions));
    expect(recto).toContain("R&amp;D &lt;pilote&gt; &quot;test&quot;");
    expect(recto).toContain("Réf : à attribuer");
    for (const xml of [recto, verso]) {
      for (const balise of ["p:sp", "p:grpSp", "p:pic", "a:p"]) {
        expect((xml.match(new RegExp(`<${balise}>`, "g")) ?? []).length).toBe((xml.match(new RegExp(`</${balise}>`, "g")) ?? []).length);
      }
    }
  });

  it("ne contient aucune métadonnée personnelle du modèle", async () => {
    const { zip } = await ouvrir(await ficheVersPptx(FICHE_IA_300, "IA 300", mentions));
    const noms = Object.keys(zip.files);
    expect(noms.some((n) => n.startsWith("customXml/") || n.includes("changesInfos") || n.endsWith("authors.xml") || n.includes("revisionInfo"))).toBe(false);
    const core = await zip.file("docProps/core.xml")!.async("string");
    expect(core).toContain("<dc:creator>ESME Executive Education</dc:creator>");
    expect(core).not.toMatch(/Lorenzo|araujo/i);
    expect(core).toContain("<dc:title>IA 300 ");
  });
});
