import {
  AlignmentType,
  BorderStyle,
  LineRuleType,
  Document,
  Footer,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  convertMillimetersToTwip,
} from "docx";
import type { Fiche } from "@/lib/fiche/schema";
import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION, libelleDuree } from "@/lib/fiche/regles";
import type { CouleursFamille, Mentions } from "@/components/fiche-catalogue";

const POLICE = "Kumbh Sans";
const NUIT = "162259";
const FRAMBOISE = "EB63A0";
const TEXTE = "3A4468";
const CREME = "FBF4EE";
const sans = (c: string) => c.replace("#", "").toUpperCase();

// Largeur utile A4 avec marges de 12 mm : 186 mm
const LARGEUR = convertMillimetersToTwip(186);
const AUCUNE_BORDURE = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};
const SANS_BORDURES_TABLE = { ...AUCUNE_BORDURE, insideHorizontal: AUCUNE_BORDURE.top, insideVertical: AUCUNE_BORDURE.top };

type Style = { couleur?: string; gras?: boolean; taille?: number; majuscules?: boolean };
const run = (text: string, s: Style = {}) =>
  new TextRun({ text, font: POLICE, color: s.couleur ?? TEXTE, bold: s.gras, size: (s.taille ?? 9.5) * 2, allCaps: s.majuscules });

const para = (enfants: TextRun[], apres = 40, align?: (typeof AlignmentType)[keyof typeof AlignmentType]) =>
  new Paragraph({ children: enfants, spacing: { after: apres, line: 264, lineRule: LineRuleType.AUTO }, alignment: align });

const titreBloc = (t: string) => para([run(t, { couleur: FRAMBOISE, gras: true, majuscules: true })], 60);

const puce = (contenu: TextRun[]) =>
  new Paragraph({
    children: [run("•  ", { couleur: FRAMBOISE }), ...contenu],
    indent: { left: 200, hanging: 200 },
    spacing: { after: 30, line: 264, lineRule: LineRuleType.AUTO },
  });

function cellule(enfants: (Paragraph | Table)[], largeurMm: number, fond?: string, marge = 3, fusion = 1) {
  const m = convertMillimetersToTwip(marge);
  return new TableCell({
    children: enfants,
    columnSpan: fusion > 1 ? fusion : undefined,
    width: { size: convertMillimetersToTwip(largeurMm), type: WidthType.DXA },
    shading: fond ? { fill: fond, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: m, bottom: m, left: m, right: m },
    borders: AUCUNE_BORDURE,
    verticalAlign: VerticalAlign.TOP,
  });
}

function tableau(lignes: TableRow[], colonnesMm: number[]) {
  const total = colonnesMm.reduce((a, b) => a + b, 0);
  return new Table({
    rows: lignes,
    width: { size: Math.min(LARGEUR, convertMillimetersToTwip(total)), type: WidthType.DXA },
    columnWidths: colonnesMm.map(convertMillimetersToTwip),
    layout: TableLayoutType.FIXED,
    borders: SANS_BORDURES_TABLE,
  });
}

/** Fiche programme en Word, reprenant la structure et les couleurs du catalogue. */
export async function ficheVersDocx(
  fiche: Fiche,
  reference: string | null,
  sousThematique: string,
  couleurs: CouleursFamille,
  mentions: Mentions,
): Promise<Buffer> {
  const bandeau = sans(couleurs.couleur_bandeau);
  const titreCouleur = sans(couleurs.couleur_titre);
  const cartoucheTexte = titreCouleur === "FFFFFF" ? "6A2B62" : NUIT;

  const enTete = tableau(
    [
      new TableRow({
        children: [
          cellule(
            [
              para([run(sousThematique, { couleur: titreCouleur, gras: true, majuscules: true, taille: 9 })], 80),
              para([run(fiche.titre, { couleur: titreCouleur, gras: true, taille: 20 })], 0),
            ],
            126,
            bandeau,
            4,
            2,
          ),
          cellule(
            [
              para([run("Durée", { couleur: cartoucheTexte, majuscules: true, taille: 8.5 })], 0, AlignmentType.CENTER),
              para([run(libelleDuree(fiche.duree_jours), { couleur: cartoucheTexte, gras: true, taille: 8.5 })], 80, AlignmentType.CENTER),
              para([run("Modalité", { couleur: cartoucheTexte, majuscules: true, taille: 8.5 })], 0, AlignmentType.CENTER),
              para([run(fiche.modalite, { couleur: cartoucheTexte, gras: true, taille: 8.5 })], 0, AlignmentType.CENTER),
            ],
            32,
            sans(couleurs.couleur_cartouche),
          ),
          cellule(
            [
              para([run("Réf. :", { couleur: "FFFFFF", majuscules: true, taille: 8.5 })], 0, AlignmentType.CENTER),
              para([run(reference ?? "à attribuer", { couleur: "FFFFFF", gras: true, taille: 11 })], 0, AlignmentType.CENTER),
            ],
            28,
            sans(couleurs.couleur_ref),
          ),
        ],
      }),
      new TableRow({
        children: [
          cellule(
            [
              para([run("Public cible", { couleur: titreCouleur, majuscules: true })], 0),
              para([run(fiche.public_cible, { couleur: titreCouleur, gras: true })], 0),
            ],
            62,
            bandeau,
            4,
          ),
          cellule(
            [
              para([run("Objectif général", { couleur: titreCouleur, majuscules: true })], 0),
              para([run(fiche.objectif_general, { couleur: titreCouleur, gras: true })], 0),
            ],
            124,
            bandeau,
            4,
            3,
          ),
        ],
      }),
    ],
    [62, 64, 32, 28],
  );

  const lesPlus = tableau(
    [
      new TableRow({
        children: [
          cellule(
            [
              para([run("Les +", { couleur: "FFFFFF", majuscules: true })], 40),
              ...fiche.les_plus.map((p) => para([run(p, { couleur: "FFFFFF", gras: true })], 30)),
            ],
            54,
            sans(couleurs.couleur_plus),
            4,
          ),
        ],
      }),
    ],
    [54],
  );

  const gauche = [
    titreBloc("Objectifs pédagogiques"),
    para([run(INTRO_OBJECTIFS, { couleur: NUIT, gras: true })]),
    ...fiche.objectifs.map((o) => puce([run(o)])),
    para([], 80),
    titreBloc("Prérequis"),
    ...fiche.prerequis.map((o) => puce([run(o)])),
    para([], 80),
    titreBloc("Méthodes et moyens pédagogiques"),
    para([run(INTRO_METHODES, { couleur: NUIT, gras: true })]),
    ...fiche.methodes.map((o) => puce([run(o)])),
    ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention
      ? [para([], 60), para([new TextRun({ text: fiche.plateau_technique.mention, italics: true, font: POLICE, size: 18, color: TEXTE })])]
      : []),
    para([], 160),
    lesPlus,
  ];

  const droite = [
    titreBloc("Programme"),
    ...fiche.programme.flatMap((s) => [
      para([run(s.titre, { couleur: NUIT, gras: true, majuscules: true })], 20),
      ...(s.intro ? [para([run(s.intro)], 30)] : []),
      ...s.points.map((p) => puce([...(p.label ? [run(`${p.label} : `, { couleur: NUIT, gras: true })] : []), run(p.texte)])),
      para([], 60),
    ]),
    para([run(LIGNE_EVALUATION, { couleur: NUIT, gras: true, majuscules: true })], 0),
  ];

  const corps = tableau(
    [new TableRow({ children: [cellule(gauche, 62, CREME, 4), cellule(droite, 124, undefined, 5)] })],
    [62, 124],
  );

  const document = new Document({
    creator: "ESME Forge",
    title: `${reference ?? ""} ${fiche.titre}`.trim(),
    styles: { default: { document: { run: { font: POLICE, size: 19, color: TEXTE } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
            margin: {
              top: convertMillimetersToTwip(12),
              bottom: convertMillimetersToTwip(14),
              left: convertMillimetersToTwip(12),
              right: convertMillimetersToTwip(12),
              footer: convertMillimetersToTwip(6),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              para([run(mentions.contact, { couleur: NUIT, gras: true, taille: 8 })], 20, AlignmentType.RIGHT),
              para(
                [
                  run(
                    `Accessibilité : référente handicap ${mentions.referente_handicap} (${mentions.contact_handicap}). NDA ${mentions.nda}. ${mentions.nda_mention}.`,
                    { taille: 7 },
                  ),
                ],
                0,
                AlignmentType.RIGHT,
              ),
            ],
          }),
        },
        children: [enTete, corps],
      },
    ],
  });
  return Packer.toBuffer(document);
}
