import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  Packer,
  Paragraph,
  ShadingType,
  TabStopType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  TextWrappingType,
  VerticalAlign,
  VerticalPositionRelativeFrom,
  WidthType,
  convertMillimetersToTwip,
} from "docx";
import type { Fiche } from "@/lib/fiche/schema";
import type { Mentions } from "@/components/fiche-catalogue";
import {
  ACCES_MODELE, EVALUATION_MODELE, INTERVENANTS_DEFAUT, SIGNATURE_MODELE, SOUS_TITRE_OBJECTIFS,
  courriel, dureeCourte, elementFiche, lieuFiche, methodesFiche, moisFiche, prerequisFiche, programmeFiche, propositionFiche,
  type ElementFiche,
} from "@/lib/fiche/presentation";
import { blocsFiche } from "@/lib/export/pptx";

const POLICE = "Arial";
const BLEU = "16418E";
const ROSE = "EC64A1";
const BLANC = "FFFFFF";

// Géométrie du modèle « Fiche Prog » (fiche IA 100X21), en mm : colonne bleue 69,5,
// gouttière 8,6 (trame visible), colonne blanche 110,7 ; marge gauche 10,4.
const GAUCHE_MM = 69.5;
const GOUTTIERE_MM = 8.6;
const DROITE_MM = 110.7;
const LARGEUR_MM = GAUCHE_MM + GOUTTIERE_MM + DROITE_MM;
const AUCUNE = { style: BorderStyle.NONE, size: 0, color: BLANC };
const SANS_BORDURE = { top: AUCUNE, bottom: AUCUNE, left: AUCUNE, right: AUCUNE };
const SANS_BORDURE_TABLE = { ...SANS_BORDURE, insideHorizontal: AUCUNE, insideVertical: AUCUNE };
const PX_CM = 37.8; // pixels (96 ppp) par cm, pour la taille des images

/**
 * Facteur de réduction du cadre en cours de rédaction (1 = taille du modèle). Comme dans le
 * PowerPoint, un texte trop long est réduit pour tenir dans son cadre : la fiche garde ses
 * deux pages et ses bordures au même endroit.
 */
let k = 1;
const reduit = (v: number) => Math.round(v * k);

type Style = { couleur?: string; gras?: boolean; taille?: number; majuscules?: boolean; espace?: number; italique?: boolean; fixe?: boolean };
const run = (text: string, s: Style = {}) => {
  const f = s.fixe ? 1 : k;
  return new TextRun({
    text,
    font: POLICE,
    color: s.couleur ?? BLEU,
    bold: s.gras,
    italics: s.italique,
    size: Math.max(10, Math.round((s.taille ?? 9) * 2 * f)),
    allCaps: s.majuscules,
    characterSpacing: s.espace === undefined ? undefined : Math.round(s.espace * f),
  });
};

/** Paragraphe au rythme du modèle : interligne exact 11,5 pt, 1,5 pt après. */
const para = (enfants: (TextRun | ImageRun)[], o: { avant?: number; apres?: number; ligne?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] } = {}) =>
  new Paragraph({
    children: enfants,
    spacing: {
      before: reduit(o.avant ?? 0),
      after: reduit(o.apres ?? 30),
      line: o.ligne === 0 ? 240 : reduit(o.ligne ?? 230),
      lineRule: o.ligne === 0 ? LineRuleType.AUTO : LineRuleType.EXACT,
    },
    alignment: o.align,
  });

/** Puce rose du modèle (retrait 0,335 cm) ; libellé en gras facultatif. */
const puce = (e: ElementFiche, couleur: string) =>
  new Paragraph({
    children: [
      run("•\t", { couleur: ROSE, taille: 9.9 }),
      ...(e.label ? [run(`${e.label} : `, { couleur, gras: true })] : []),
      run(e.texte, { couleur }),
    ],
    indent: { left: 190, hanging: 190 },
    tabStops: [{ type: TabStopType.LEFT, position: 190 }],
    spacing: { after: reduit(30), line: reduit(230), lineRule: LineRuleType.EXACT },
  });

/** Icônes et logo du modèle, rendus en PNG (public/fiche-prog/png). */
const icones = new Map<string, Buffer>();
function image(nom: string, largeurCm: number, hauteurCm: number) {
  if (!icones.has(nom)) icones.set(nom, readFileSync(path.join(process.cwd(), "public", "fiche-prog", "png", `${nom}.png`)));
  return new ImageRun({ type: "png", data: icones.get(nom)!, transformation: { width: Math.round(largeurCm * PX_CM), height: Math.round(hauteurCm * PX_CM) } });
}

/** Trame de fond du modèle, derrière le texte, positionnée sur la page. */
let trame: Buffer | null = null;
function fond(hautCm: number, hauteurCm: number) {
  trame ??= readFileSync(path.join(process.cwd(), "public", "fiche-prog", "fond.png"));
  return new ImageRun({
    type: "png",
    data: trame,
    transformation: { width: Math.round(21 * PX_CM), height: Math.round(hauteurCm * PX_CM) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: Math.round(hautCm * 360000) },
      behindDocument: true,
      wrap: { type: TextWrappingType.NONE },
    },
  });
}

/** Titre de rubrique : 10 pt gras, capitales roses espacées de 1 pt, interligne 13 pt. */
const titre = (t: string, avant = 0) => para([run(t, { couleur: ROSE, gras: true, majuscules: true, taille: 10, espace: 20 })], { avant, ligne: 260 });
/** Sous-titre : 8,5 pt gras, capitales espacées de 0,6 pt, 3 pt avant. */
const sousTitre = (t: string, avant = 60) => para([run(t, { gras: true, majuscules: true, taille: 8.5, espace: 12 })], { avant });

type Contenu = Paragraph[];
const texte = (t: string, couleur: string, gras = false) => para([run(t, { couleur, gras })]);
const libelle = (label: string, t: string, couleur: string) => para([run(`${label} : `, { couleur, gras: true }), run(t, { couleur })]);

/** Bloc de la colonne bleue : icône (taille du modèle), titre rose, texte blanc. */
function blocGauche(icone: [string, number, number], nom: string, contenu: Contenu, premier = false): Paragraph[] {
  return [para([image(...icone)], { avant: premier ? 0 : 260, apres: 80, ligne: 0 }), titre(nom), ...contenu];
}

/** Bloc de droite : grande icône, titre rose, texte bleu. */
function blocDroit(icone: [string, number, number], nom: string, contenu: Contenu, premier = false): Paragraph[] {
  return [para([image(...icone)], { avant: premier ? 0 : 200, apres: 60, ligne: 0 }), titre(nom), ...contenu];
}

function cellule(enfants: Paragraph[], largeurMm: number, fondCellule?: string, marges = { haut: 4.2, cote: 4.7 }) {
  return new TableCell({
    children: enfants.length ? enfants : [para([])],
    width: { size: convertMillimetersToTwip(largeurMm), type: WidthType.DXA },
    shading: fondCellule ? { fill: fondCellule, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: {
      top: convertMillimetersToTwip(marges.haut),
      bottom: convertMillimetersToTwip(marges.haut),
      left: convertMillimetersToTwip(marges.cote),
      right: convertMillimetersToTwip(marges.cote),
    },
    borders: SANS_BORDURE,
    verticalAlign: VerticalAlign.TOP,
  });
}

/** Recto ou verso : colonne bleue, gouttière, colonne blanche, de hauteur fixe `hauteurMm`. */
function page(gauche: Paragraph[], droite: Paragraph[], hauteurMm: number) {
  return new Table({
    rows: [
      new TableRow({
        height: { value: convertMillimetersToTwip(hauteurMm), rule: HeightRule.EXACT },
        cantSplit: true,
        children: [cellule(gauche, GAUCHE_MM, BLEU), cellule([], GOUTTIERE_MM, undefined, { haut: 0, cote: 0 }), cellule(droite, DROITE_MM, BLANC, { haut: 3.6, cote: 4.9 })],
      }),
    ],
    width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
    columnWidths: [GAUCHE_MM, GOUTTIERE_MM, DROITE_MM].map(convertMillimetersToTwip),
    layout: TableLayoutType.FIXED,
    borders: SANS_BORDURE_TABLE,
  });
}

/**
 * Fiche programme en Word au modèle ESME « Fiche Prog » (fiche IA 100X21) : en-tête (logo,
 * filet rose, titre, réf.), bandeau « Notre proposition pédagogique », recto et verso avec
 * la colonne bleue des informations pratiques, mêmes rubriques, tailles et couleurs que le
 * PowerPoint. Les libellés des rubriques sont ceux que l'import sait relire (aller-retour
 * Word → ESME Forge).
 */
export async function ficheVersDocx(fiche: Fiche, reference: string | null, mentions: Mentions, majLe?: string): Promise<Buffer> {
  const contact = courriel(mentions.contact);
  const { dispositions } = blocsFiche(fiche, mentions);
  // Word espace un peu plus ses blocs que PowerPoint : marge de sécurité dès qu'il faut réduire.
  const facteur = (e: number) => (e < 1 ? e * 0.94 : 1);
  const prerequis = prerequisFiche(fiche);
  const proposition = propositionFiche(fiche);
  const suite = (fiche.suite_parcours ?? []).filter(Boolean);
  const modalites = [
    fiche.modalite,
    ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention ? [fiche.plateau_technique.mention] : []),
  ];

  const enTete = new Table({
    rows: [
      new TableRow({
        height: { value: convertMillimetersToTwip(42), rule: HeightRule.EXACT },
        children: [
          cellule([para([image("logo", 2.45, 3.07)], { ligne: 0, apres: 0 })], 29.9, undefined, { haut: 0, cote: 0 }),
          new TableCell({
            children: [
              para([run(fiche.titre, { gras: true, taille: fiche.titre.length > 75 ? 16 : 20, fixe: true })], { ligne: fiche.titre.length > 75 ? 370 : 460, apres: 120 }),
              para([run(`Réf : ${reference ?? "à attribuer"}`, { taille: 12, majuscules: true, fixe: true })], { avant: 40, ligne: 0, apres: 0 }),
            ],
            width: { size: convertMillimetersToTwip(LARGEUR_MM - 29.9), type: WidthType.DXA },
            margins: { left: convertMillimetersToTwip(6.4) },
            borders: { ...SANS_BORDURE, left: { style: BorderStyle.SINGLE, size: 6, color: ROSE } },
            verticalAlign: VerticalAlign.CENTER,
          }),
        ],
      }),
    ],
    width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
    columnWidths: [29.9, LARGEUR_MM - 29.9].map(convertMillimetersToTwip),
    layout: TableLayoutType.FIXED,
    borders: SANS_BORDURE_TABLE,
  });

  // Bandeau « Notre proposition pédagogique » sur fond blanc, pleine largeur (masque la trame)
  k = facteur(dispositions.bandeau?.echelle ?? 1);
  const bandeau = proposition
    ? [
        para([], { apres: 60, ligne: 0 }),
        new Table({
          rows: [new TableRow({ height: { value: convertMillimetersToTwip(23), rule: HeightRule.EXACT }, children: [cellule([
            titre("Notre proposition pédagogique"),
            para([
              run(proposition.suite ? `${proposition.accroche} ` : proposition.accroche, { gras: true, italique: true }),
              run(proposition.suite),
            ]),
          ], LARGEUR_MM, BLANC, { haut: 0.8, cote: 2.5 })] })],
          width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
          columnWidths: [convertMillimetersToTwip(LARGEUR_MM)],
          layout: TableLayoutType.FIXED,
          borders: SANS_BORDURE_TABLE,
        }),
        para([], { apres: 100, ligne: 0 }),
      ]
    : [para([], { apres: 200 })];

  k = facteur(dispositions.gauche.echelle);
  const rectoGauche = [
      ...blocGauche(["public", 0.86, 0.67], "Public concerné", [texte(fiche.public_cible, BLANC)], true),
      ...blocGauche(["prerequis", 0.59, 0.59], "Prérequis",
        prerequis.length === 1 ? [texte(prerequis[0], BLANC)] : prerequis.map((t) => puce({ texte: t }, BLANC))),
      ...blocGauche(["duree", 0.71, 0.71], "Durée", [texte(dureeCourte(fiche.duree_jours), BLANC, true)]),
      ...blocGauche(["modalite", 0.8, 0.8], "Modalités", modalites.map((t) => puce({ texte: t }, BLANC))),
      ...blocGauche(["tarifs", 1, 1], "Tarif", [texte("Sur demande", BLANC, true), texte(`Tarif communiqué sur demande à ${contact}`, BLANC)]),
      ...blocGauche(["public", 0.86, 0.67], "Intervenants", [texte(fiche.intervenants?.trim() || INTERVENANTS_DEFAUT, BLANC)]),
  ];
  k = facteur(dispositions.droite.echelle);
  const rectoDroite = [
      ...blocDroit(["objectifs", 1.34, 1.34], "Objectifs pédagogiques", [
        texte(fiche.objectif_general, BLEU),
        sousTitre(SOUS_TITRE_OBJECTIFS),
        ...fiche.objectifs.map((o) => puce({ texte: o }, BLEU)),
      ], true),
      ...blocDroit(["methodes", 1.4, 1.27], "Méthodes pédagogiques", methodesFiche(fiche).map((m) => puce(elementFiche(m), BLEU))),
      ...blocDroit(["evaluation", 1.02, 1.31], "Notre signature pédagogique", SIGNATURE_MODELE.map((e) => puce(e, BLEU))),
  ];
  const recto = page(rectoGauche, rectoDroite, proposition ? 200 : 218);

  k = facteur(dispositions.versoGauche.echelle);
  const versoGauche = [
      ...blocGauche(["ressources", 0.66, 0.83], "Modalités d’évaluation", EVALUATION_MODELE.map((e) => puce(e, BLANC)), true),
      ...(suite.length ? blocGauche(["accessibilite", 0.8, 0.8], "Suite de parcours", suite.map((t) => puce({ texte: t }, BLANC))) : []),
      ...blocGauche(["infos", 0.74, 0.74], "Accessibilité", [
        texte("Accessible aux personnes en situation de handicap : nous contacter pour adapter les modalités.", BLANC),
        libelle("Référente handicap", `${mentions.referente_handicap} – ${mentions.contact_handicap}`, BLANC),
      ]),
      ...blocGauche(["indicateurs", 0.91, 0.53], "Modalités et délais d’accès", [
        texte(ACCES_MODELE, BLANC),
        libelle("Contact", mentions.contact.replace(/^nous contacter\s*:\s*/i, ""), BLANC),
      ]),
      ...blocGauche(["adresse", 0.78, 0.78], "Lieu", [texte(lieuFiche(fiche.modalite), BLANC)]),
  ];
  k = facteur(dispositions.programme.echelle);
  const versoDroite = blocDroit(["programme", 0.96, 1.43], "Programme", [
      ...programmeFiche(fiche).flatMap((s, i) => [
        sousTitre(s.titre, i ? 90 : 0),
        ...(s.intro ? [texte(s.intro, BLEU)] : []),
        ...s.points.map((p) => puce({ label: p.label, texte: p.texte }, BLEU)),
      ]),
      ...(fiche.les_plus.length ? [titre("Les +", 180), ...fiche.les_plus.map((p) => texte(p, BLEU, true))] : []),
  ], true);
  const verso = page(versoGauche, versoDroite, 245);
  k = 1;

  const document = new Document({
    creator: "ESME Executive Education",
    title: `${reference ?? ""} ${fiche.titre}`.trim(),
    styles: { default: { document: { run: { font: POLICE, size: 18, color: BLEU } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
            margin: {
              top: convertMillimetersToTwip(0),
              bottom: convertMillimetersToTwip(14),
              left: convertMillimetersToTwip(10.4),
              right: convertMillimetersToTwip(210 - 10.4 - LARGEUR_MM),
              footer: convertMillimetersToTwip(6),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  run(`Mise à jour : ${moisFiche(majLe ?? new Date().toISOString())}`),
                  run(`\tESME Executive Education · NDA ${mentions.nda}`, { gras: true, taille: 10 }),
                ],
                tabStops: [{ type: TabStopType.RIGHT, position: convertMillimetersToTwip(LARGEUR_MM) }],
                spacing: { after: 0 },
              }),
              para([run(mentions.nda_mention, { taille: 7 })], { align: AlignmentType.RIGHT, ligne: 0, apres: 0 }),
            ],
          }),
        },
        children: [
          para([fond(5.21, 24.49)], { ligne: 0, apres: 0 }),
          enTete,
          ...bandeau,
          recto,
          new Paragraph({
            children: [fond(1.93, 27.77), run(reference ? `${reference} · ${fiche.titre}` : fiche.titre, { gras: true, taille: 14 })],
            pageBreakBefore: true,
            spacing: { before: 280, after: 280 },
          }),
          verso,
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}
