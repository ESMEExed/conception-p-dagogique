import { readFileSync } from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  LineRuleType,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  TabStopType,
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
import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION } from "@/lib/fiche/regles";
import type { Mentions } from "@/components/fiche-catalogue";
import {
  courriel, dateFiche, dureeFiche, EVALUATION_FICHE, methodesFiche, prerequisFiche, programmeFiche, RESSOURCES_FICHE,
} from "@/lib/fiche/presentation";

const POLICE = "Arial";
const BLEU = "16418E";
const ROSE = "EC64A1";
const BLANC = "FFFFFF";

// A4, marges de 10 mm : 190 mm utiles ; colonne bleue de 70 mm, comme le modèle « Fiche Prog »
const GAUCHE_MM = 70;
const DROITE_MM = 120;
const AUCUNE = { style: BorderStyle.NONE, size: 0, color: BLANC };
const SANS_BORDURE = { top: AUCUNE, bottom: AUCUNE, left: AUCUNE, right: AUCUNE };
const SANS_BORDURE_TABLE = { ...SANS_BORDURE, insideHorizontal: AUCUNE, insideVertical: AUCUNE };

type Style = { couleur?: string; gras?: boolean; taille?: number; majuscules?: boolean; espace?: number; italique?: boolean };
const run = (text: string, s: Style = {}) =>
  new TextRun({
    text,
    font: POLICE,
    color: s.couleur ?? BLEU,
    bold: s.gras,
    italics: s.italique,
    size: (s.taille ?? 9.5) * 2,
    allCaps: s.majuscules,
    characterSpacing: s.espace,
  });

const para = (enfants: (TextRun | ImageRun)[], apres = 40, align?: (typeof AlignmentType)[keyof typeof AlignmentType]) =>
  new Paragraph({ children: enfants, spacing: { after: apres, line: 260, lineRule: LineRuleType.AUTO }, alignment: align });

const puce = (contenu: TextRun[]) =>
  new Paragraph({
    children: [run("•  ", { couleur: ROSE }), ...contenu],
    indent: { left: 220, hanging: 220 },
    spacing: { after: 30, line: 260, lineRule: LineRuleType.AUTO },
  });

/** Icônes et logo du modèle, rendus en PNG (public/fiche-prog/png). */
const icones = new Map<string, Buffer>();
function image(nom: string, largeur: number, hauteur: number) {
  if (!icones.has(nom)) icones.set(nom, readFileSync(path.join(process.cwd(), "public", "fiche-prog", "png", `${nom}.png`)));
  return new ImageRun({ type: "png", data: icones.get(nom)!, transformation: { width: largeur, height: hauteur } });
}

const libelle = (t: string, taille = 9) => run(t, { couleur: ROSE, gras: true, majuscules: true, taille, espace: 24 });

/** Bloc de la colonne bleue : icône, libellé rose, texte blanc. */
function blocGauche(icone: string, titre: string, contenu: Paragraph[]): Paragraph[] {
  return [para([image(icone, 22, 22)], 60), para([libelle(titre)], 20), ...contenu, para([], 260)];
}

/** Bloc de droite : grande icône, libellé rose, texte bleu. */
function blocDroit(icone: string, titre: string, contenu: Paragraph[]): Paragraph[] {
  return [para([image(icone, 32, 32)], 80), para([libelle(titre, 10)], 40), ...contenu, para([], 280)];
}

const blanc = (t: string, s: Style = {}) => run(t, { couleur: BLANC, ...s });
const sousTitre = (t: string) => para([run(t, { gras: true, majuscules: true, taille: 8.5, espace: 10 })], 20);

function cellule(enfants: Paragraph[], largeurMm: number, fond?: string, marges = { haut: 8, cote: 5 }) {
  return new TableCell({
    children: enfants,
    width: { size: convertMillimetersToTwip(largeurMm), type: WidthType.DXA },
    shading: fond ? { fill: fond, type: ShadingType.CLEAR, color: "auto" } : undefined,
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

/** Recto ou verso : la colonne bleue descend au moins à `hauteurMm` (bas de page). */
function page(gauche: Paragraph[], droite: Paragraph[], hauteurMm: number) {
  return new Table({
    rows: [new TableRow({ height: { value: convertMillimetersToTwip(hauteurMm), rule: HeightRule.ATLEAST }, children: [cellule(gauche, GAUCHE_MM, BLEU), cellule(droite, DROITE_MM, undefined, { haut: 0, cote: 7 })] })],
    width: { size: convertMillimetersToTwip(GAUCHE_MM + DROITE_MM), type: WidthType.DXA },
    columnWidths: [GAUCHE_MM, DROITE_MM].map(convertMillimetersToTwip),
    layout: TableLayoutType.FIXED,
    borders: SANS_BORDURE_TABLE,
  });
}

/**
 * Fiche programme en Word au modèle ESME « Fiche Prog » : en-tête (logo, titre, réf.),
 * recto et verso avec la colonne bleue des informations pratiques. Les libellés des
 * rubriques sont ceux que l'import sait relire (aller-retour Word → ESME Forge).
 */
export async function ficheVersDocx(fiche: Fiche, reference: string | null, mentions: Mentions, majLe?: string): Promise<Buffer> {
  const contact = courriel(mentions.contact);
  const prerequis = prerequisFiche(fiche);

  const enTete = new Table({
    rows: [
      new TableRow({
        children: [
          cellule([para([image("logo", 64, 80)], 0)], 30, undefined, { haut: 0, cote: 0 }),
          new TableCell({
            children: [
              para([run(fiche.titre, { gras: true, taille: 19 })], 60),
              para([run(`RÉF : ${reference ?? "à attribuer"}`, { taille: 11 })], 0),
            ],
            width: { size: convertMillimetersToTwip(160), type: WidthType.DXA },
            margins: { left: convertMillimetersToTwip(6) },
            borders: { ...SANS_BORDURE, left: { style: BorderStyle.SINGLE, size: 6, color: BLEU } },
            verticalAlign: VerticalAlign.CENTER,
          }),
        ],
      }),
    ],
    width: { size: convertMillimetersToTwip(190), type: WidthType.DXA },
    columnWidths: [30, 160].map(convertMillimetersToTwip),
    layout: TableLayoutType.FIXED,
    borders: SANS_BORDURE_TABLE,
  });

  const recto = page(
    [
      ...blocGauche("public", "Public concerné", [para([blanc(fiche.public_cible)])]),
      ...blocGauche("prerequis", "Prérequis", prerequis.map((p) => puce([blanc(p)]))),
      ...blocGauche("duree", "Durée", [para([blanc(dureeFiche(fiche.duree_jours))])]),
      ...blocGauche("modalite", "Modalité", [para([blanc(fiche.modalite)])]),
      ...blocGauche("tarifs", "Tarifs", [para([blanc(`Tarif communiqué sur demande à ${contact}`)])]),
    ],
    [
      ...blocDroit("objectifs", "Objectifs", [
        sousTitre("Objectif général"),
        para([run(fiche.objectif_general)], 120),
        sousTitre("Objectifs pédagogiques"),
        para([run(INTRO_OBJECTIFS, { gras: true })]),
        ...fiche.objectifs.map((o) => puce([run(o)])),
      ]),
      ...blocDroit("methodes", "Méthodes et moyens pédagogiques", [
        para([run(INTRO_METHODES, { gras: true })]),
        ...methodesFiche(fiche).map((m) => puce([run(m)])),
        ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention
          ? [para([run(fiche.plateau_technique.mention, { italique: true })])]
          : []),
      ]),
      ...blocDroit("evaluation", "Modalités d’évaluation", [
        para([run(EVALUATION_FICHE.intro)]),
        ...EVALUATION_FICHE.elements.map((e) => puce([run(e)])),
      ]),
    ],
    222,
  );

  const verso = page(
    [
      ...blocGauche("ressources", "Ressources pédagogiques", [para([blanc(RESSOURCES_FICHE.intro)]), ...RESSOURCES_FICHE.elements.map((e) => puce([blanc(e)]))]),
      ...blocGauche("accessibilite", "Accessibilité", [
        para([
          blanc(
            `Nos formations sont accessibles à tous ; en cas de besoin spécifique (notamment situation de handicap), merci de nous contacter à ${mentions.contact_handicap} afin d’adapter les modalités pédagogiques.`,
          ),
        ]),
      ]),
      ...blocGauche("infos", "Infos utiles", [
        puce([blanc("Modalités d’accès : ", { gras: true }), blanc(`pour vous inscrire et nous écrire : ${contact}`)]),
        puce([blanc("Délais d’accès : ", { gras: true }), blanc("sur demande à minima 2 semaines avant la date souhaitée en fonction des disponibilités des formateurs.")]),
        puce([blanc("Référent pédagogique : ", { gras: true }), blanc(`Responsable pédagogique : ${mentions.referente_handicap} – ${mentions.contact_handicap}`)]),
      ]),
      ...blocGauche("indicateurs", "Indicateurs de performance", [para([blanc("Coconstruits avec vous")])]),
      ...blocGauche("adresse", "Adresse", [
        para([blanc("ESME bâtiment Brandebourg")], 0),
        para([blanc("65 bd de Brandebourg")], 0),
        para([blanc("94200 Ivry-sur-Seine")]),
      ]),
    ],
    blocDroit("programme", "Programme", [
      ...programmeFiche(fiche).flatMap((s) => [
        sousTitre(s.titre),
        ...(s.intro ? [para([run(s.intro)], 30)] : []),
        ...s.points.map((p) => puce([...(p.label ? [run(`${p.label} : `, { gras: true })] : []), run(p.texte)])),
        para([], 100),
      ]),
      sousTitre(LIGNE_EVALUATION),
      para([], 100),
      ...(fiche.les_plus.length ? [sousTitre("Les +"), ...fiche.les_plus.map((p) => puce([run(p)]))] : []),
    ]),
    264,
  );

  const document = new Document({
    creator: "ESME Forge",
    title: `${reference ?? ""} ${fiche.titre}`.trim(),
    styles: { default: { document: { run: { font: POLICE, size: 19, color: BLEU } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: convertMillimetersToTwip(210), height: convertMillimetersToTwip(297) },
            margin: {
              top: convertMillimetersToTwip(10),
              bottom: convertMillimetersToTwip(16),
              left: convertMillimetersToTwip(10),
              right: convertMillimetersToTwip(10),
              footer: convertMillimetersToTwip(6),
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                children: [
                  run(majLe ? `Dernière mise à jour ${dateFiche(majLe)}` : "", { taille: 8 }),
                  run("\tESME Executive Education", { gras: true, taille: 8 }),
                ],
                tabStops: [{ type: TabStopType.RIGHT, position: convertMillimetersToTwip(190) }],
                spacing: { after: 20 },
              }),
              para([run(`NDA ${mentions.nda} – ${mentions.nda_mention}. Référente handicap : ${mentions.referente_handicap}.`, { taille: 7 })], 0),
            ],
          }),
        },
        children: [enTete, para([], 200), recto, new Paragraph({ children: [new PageBreak()] }), verso],
      },
    ],
  });
  return Packer.toBuffer(document);
}
