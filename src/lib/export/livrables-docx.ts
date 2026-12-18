import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AlignmentType, BorderStyle, Document, Footer, Header, ImageRun, LevelFormat, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType, convertMillimetersToTwip,
} from "docx";
import type { Mentions } from "@/components/fiche-catalogue";
import type { Memo, PartieExercices } from "@/lib/livrables/schemas";

const POLICE = "Arial";
const NUIT = "162259";
const BLEU = "174290";
const FRAMBOISE = "B8306F";
const SABLE = "F4E4D9";
const CREME = "FBF4EE";
const AUCUNE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const SANS = { top: AUCUNE, bottom: AUCUNE, left: AUCUNE, right: AUCUNE };
const LARGEUR_MM = 180;

const r = (text: string, o: { gras?: boolean; couleur?: string; taille?: number; italique?: boolean; majuscules?: boolean } = {}) =>
  new TextRun({ text, font: POLICE, bold: o.gras, italics: o.italique, color: o.couleur ?? NUIT, size: Math.round((o.taille ?? 10) * 2), allCaps: o.majuscules });
const p = (enfants: TextRun[], o: { avant?: number; apres?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
  new Paragraph({ children: enfants, spacing: { before: o.avant ?? 0, after: o.apres ?? 80 }, alignment: o.align });
const puce = (texte: string, niveau: "puce" | "num" = "puce", gras?: string) =>
  new Paragraph({
    children: [...(gras ? [r(`${gras} : `, { gras: true })] : []), r(texte)],
    numbering: { reference: niveau === "puce" ? "puces" : "numeros", level: 0 },
    spacing: { after: 60 },
  });
const titreRubrique = (t: string, avant = 240) =>
  new Paragraph({
    children: [r(t, { gras: true, couleur: FRAMBOISE, taille: 11, majuscules: true })],
    spacing: { before: avant, after: 100 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "EB63A0", space: 2 } },
  });
const encadre = (enfants: Paragraph[], fond = CREME) =>
  new Table({
    rows: [new TableRow({ children: [new TableCell({
      children: enfants,
      shading: { fill: fond, type: ShadingType.CLEAR, color: "auto" },
      margins: { top: 120, bottom: 120, left: 200, right: 200 },
      borders: { ...SANS, left: { style: BorderStyle.SINGLE, size: 24, color: "EB63A0" } },
    })] })],
    width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
    columnWidths: [convertMillimetersToTwip(LARGEUR_MM)],
    layout: TableLayoutType.FIXED,
  });

function document(titre: string, sousTitre: string, reference: string | null, mentions: Mentions, corps: (Paragraph | Table)[]) {
  const logo = readFileSync(path.join(process.cwd(), "public", "fiche-prog", "png", "logo.png"));
  return new Document({
    creator: "ESME Executive Education",
    title: titre,
    styles: { default: { document: { run: { font: POLICE, size: 20, color: NUIT } } } },
    numbering: {
      config: [
        { reference: "puces", levels: [{ level: 0, format: LevelFormat.BULLET, text: "▪", alignment: AlignmentType.LEFT, style: { run: { color: "EB63A0" }, paragraph: { indent: { left: 300, hanging: 220 } } } }] },
        { reference: "numeros", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { run: { bold: true, color: BLEU }, paragraph: { indent: { left: 360, hanging: 300 } } } }] },
      ],
    },
    sections: [{
      properties: { page: { margin: { top: convertMillimetersToTwip(15), bottom: convertMillimetersToTwip(15), left: convertMillimetersToTwip(15), right: convertMillimetersToTwip(15) } } },
      headers: {
        default: new Header({ children: [new Table({
          rows: [new TableRow({ children: [
            new TableCell({ children: [new Paragraph({ children: [new ImageRun({ type: "png", data: logo, transformation: { width: 34, height: 43 } })] })], width: { size: 900, type: WidthType.DXA }, borders: SANS }),
            new TableCell({
              children: [
                p([r(titre, { gras: true, couleur: NUIT, taille: 15 })], { apres: 20 }),
                p([r(sousTitre, { couleur: BLEU, taille: 10 }), ...(reference ? [r(`  ·  Réf. ${reference}`, { couleur: BLEU, taille: 10 })] : [])], { apres: 0 }),
              ],
              borders: { ...SANS, left: { style: BorderStyle.SINGLE, size: 12, color: "EB63A0" } },
              margins: { left: 160 },
            }),
          ] })],
          width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
          columnWidths: [900, convertMillimetersToTwip(LARGEUR_MM) - 900],
          layout: TableLayoutType.FIXED,
          borders: { ...SANS, insideHorizontal: AUCUNE, insideVertical: AUCUNE },
        })] }),
      },
      footers: {
        default: new Footer({ children: [new Paragraph({
          children: [
            r(`ESME Executive Education · NDA ${mentions.nda} · Référente handicap : ${mentions.referente_handicap}`, { taille: 8, couleur: BLEU }),
            new TextRun({ children: ["\t", PageNumber.CURRENT], font: POLICE, size: 16, color: FRAMBOISE, bold: true }),
          ],
          tabStops: [{ type: "right", position: convertMillimetersToTwip(LARGEUR_MM) }],
        })] }),
      },
      children: corps,
    }],
  });
}

/** Briques de mise en page ESME, partagées avec les documents de l'e-learning. */
export const briquesDocx = { r, p, puce, titreRubrique, encadre, document, Packer, LARGEUR_MM, couleurs: { NUIT, BLEU, FRAMBOISE, SABLE, CREME } };

/** Fiche mémo remise aux participants : l'essentiel, la méthode, les pièges, le vocabulaire. */
export async function memoVersDocx(m: Memo, d: { titre: string; reference: string | null; mentions: Mentions }): Promise<Buffer> {
  const corps: (Paragraph | Table)[] = [
    p([r(m.titre, { gras: true, couleur: NUIT, taille: 20 })], { avant: 120, apres: 60 }),
    p([r(m.accroche, { italique: true, couleur: BLEU, taille: 11 })], { apres: 160 }),
    ...m.rubriques.flatMap((x) => [titreRubrique(x.titre, 160), ...x.points.map((t) => puce(t))]),
    titreRubrique("La méthode"),
    ...m.methode.map((t) => { const [a, ...b] = t.split(" : "); return b.length ? puce(b.join(" : "), "num", a) : puce(t, "num"); }),
    titreRubrique("Pièges à éviter"),
    encadre(m.pieges.map((t) => puce(t)), SABLE),
    titreRubrique("Vocabulaire clé"),
    ...m.glossaire.map((g) => p([r(`${g.terme} : `, { gras: true, couleur: BLEU }), r(g.definition)], { apres: 60 })),
    titreRubrique("Dès demain"),
    encadre(m.des_demain.map((t) => puce(t))),
  ];
  return Packer.toBuffer(document(`Fiche mémo – ${d.titre}`, "Fiche mémo du participant", d.reference, d.mentions, corps));
}

/** Livret d'exercices : énoncés pour les participants, puis corrigés pour le formateur. */
export async function exercicesVersDocx(parties: PartieExercices[], d: { titre: string; reference: string | null; mentions: Mentions }): Promise<Buffer> {
  let n = 0;
  const numeros = parties.map((x) => x.exercices.map(() => ++n));
  const enonces = parties.flatMap((partie, i) => [
    new Paragraph({ children: [r(`Module ${i + 1} · ${partie.titre}`, { gras: true, couleur: "FFFFFF", taille: 13 })], shading: { fill: BLEU, type: ShadingType.CLEAR, color: "auto" }, spacing: { before: i ? 300 : 120, after: 120 }, indent: { left: 100 }, pageBreakBefore: i > 0 }),
    ...partie.exercices.flatMap((e, j) => [
      titreRubrique(`Exercice ${numeros[i][j]} · ${e.titre}`, j ? 280 : 120),
      p([r(`${e.type} · ${e.duree_minutes} min · ${e.organisation}`, { couleur: BLEU, gras: true, taille: 9.5 })]),
      p([r("Objectif : ", { gras: true }), r(e.objectif)]),
      encadre([p([r("Situation", { gras: true, couleur: FRAMBOISE })], { apres: 60 }), ...e.contexte.split(/\n+/).filter(Boolean).map((t) => p([r(t)]))]),
      p([r("Consignes", { gras: true, couleur: BLEU })], { avant: 140, apres: 60 }),
      ...e.consignes.map((c) => puce(c, "num")),
      p([r("Production attendue : ", { gras: true }), r(e.production)], { avant: 100 }),
    ]),
  ]);
  const corriges = parties.flatMap((partie, i) =>
    partie.exercices.flatMap((e, j) => [
      titreRubrique(`Corrigé – exercice ${numeros[i][j]} · ${e.titre}`, i || j ? 280 : 120),
      ...e.corrige.map((c) => puce(c)),
      p([r("Critères de réussite", { gras: true, couleur: BLEU })], { avant: 100, apres: 60 }),
      ...e.criteres.map((c) => puce(c)),
      ...(e.variantes.trim() ? [p([r("Variante : ", { gras: true }), r(e.variantes)], { avant: 80 })] : []),
    ]),
  );
  const corps: (Paragraph | Table)[] = [
    p([r("Livret d’exercices", { gras: true, taille: 20 })], { avant: 120, apres: 60 }),
    p([r(`${n} exercice${n > 1 ? "s" : ""} · ${parties.length} module${parties.length > 1 ? "s" : ""}`, { couleur: BLEU })], { apres: 200 }),
    ...enonces,
    new Paragraph({ children: [r("Corrigés – réservé au formateur", { gras: true, couleur: "FFFFFF", taille: 14 })], shading: { fill: "EB63A0", type: ShadingType.CLEAR, color: "auto" }, pageBreakBefore: true, spacing: { after: 160 }, indent: { left: 100 } }),
    ...corriges,
  ];
  return Packer.toBuffer(document(`Exercices – ${d.titre}`, "Livret d’exercices et corrigés", d.reference, d.mentions, corps));
}
