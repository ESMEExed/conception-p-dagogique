import { readFileSync } from "node:fs";
import path from "node:path";
import PptxGenJS from "pptxgenjs";
import type { Mentions } from "@/components/fiche-catalogue";
import { dureeCourte } from "@/lib/fiche/presentation";
import type { Diapo, PartiePlan, PartieSupport } from "@/lib/livrables/schemas";

// Charte ESME Executive Education (mêmes couleurs que l'application et la fiche programme)
const NUIT = "162259";
const BLEU = "174290";
const FRAMBOISE = "EB63A0";
const FRAMBOISE_FONCE = "B8306F";
const ROSE = "F4ABBF";
const SABLE = "F4E4D9";
const CREME = "FBF4EE";
const POLICE = "Arial";

const L = 13.333; // format 16:9 (pouces)
const H = 7.5;

const image = (nom: string) => `data:image/png;base64,${readFileSync(path.join(process.cwd(), "public", "fiche-prog", ...nom.split("/"))).toString("base64")}`;

export type DonneesSupport = {
  titre: string;
  reference: string | null;
  duree_jours: number;
  plan: PartiePlan[];
  parties: PartieSupport[];
  mentions: Mentions;
};

/**
 * Support de cours au format ESME : couverture, sommaire, intercalaire par module, puis les
 * diapositives du module mises en page selon leur type (notion, étapes, comparaison, cas de
 * terrain, repères chiffrés, activité, synthèse), notes du formateur, page de clôture.
 */
export async function supportVersPptx(d: DonneesSupport): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "ESME Executive Education";
  pptx.company = "ESME Executive Education";
  pptx.title = `${d.reference ? `${d.reference} · ` : ""}${d.titre} – Support de cours`;
  pptx.theme = { headFontFace: POLICE, bodyFontFace: POLICE };

  const logo = image("png/logo.png");
  const logoBlanc = image("png/logo-blanc.png");
  const trame = image("fond.png");
  const pied = `ESME Executive Education${d.reference ? ` · ${d.reference}` : ""} · ${d.titre}`;

  pptx.defineSlideMaster({
    title: "ESME",
    background: { color: "FFFFFF" },
    objects: [
      { rect: { x: 0, y: 0, w: 0.12, h: H, fill: { color: FRAMBOISE } } },
      { image: { x: 0.45, y: H - 0.68, w: 0.37, h: 0.47, data: logo } },
      { text: { text: pied, options: { x: 0.95, y: H - 0.62, w: 9.5, h: 0.35, fontFace: POLICE, fontSize: 9, color: BLEU } } },
    ],
    slideNumber: { x: L - 1.0, y: H - 0.62, w: 0.6, h: 0.35, fontFace: POLICE, fontSize: 10, color: FRAMBOISE_FONCE, bold: true, align: "right" },
  });

  // ---- Couverture ----
  const couverture = pptx.addSlide();
  couverture.background = { color: "FFFFFF" };
  couverture.addImage({ data: trame, x: 8.6, y: 0, w: 5.4, h: 7.53 });
  couverture.addShape(pptx.ShapeType.rect, { x: 8.6, y: 0, w: 4.733, h: H, fill: { color: BLEU, transparency: 8 } });
  couverture.addImage({ data: logo, x: 0.8, y: 0.6, w: 0.95, h: 1.2 });
  couverture.addShape(pptx.ShapeType.rect, { x: 2.0, y: 0.65, w: 0.04, h: 1.1, fill: { color: FRAMBOISE } });
  couverture.addText("SUPPORT DE COURS", { x: 2.25, y: 0.75, w: 5.5, h: 0.4, fontFace: POLICE, fontSize: 14, bold: true, color: FRAMBOISE_FONCE, charSpacing: 3 });
  if (d.reference) couverture.addText(`Réf. ${d.reference}`, { x: 2.25, y: 1.15, w: 5.5, h: 0.4, fontFace: POLICE, fontSize: 14, color: BLEU });
  couverture.addText(d.titre, { x: 0.8, y: 2.3, w: 7.4, h: 2.6, fontFace: POLICE, fontSize: 38, bold: true, color: NUIT, valign: "top", fit: "shrink" });
  couverture.addShape(pptx.ShapeType.rect, { x: 0.8, y: 5.1, w: 1.4, h: 0.08, fill: { color: FRAMBOISE } });
  couverture.addText(`${dureeCourte(d.duree_jours)} · ${d.plan.length} module${d.plan.length > 1 ? "s" : ""}`, { x: 0.8, y: 5.35, w: 7, h: 0.45, fontFace: POLICE, fontSize: 16, color: BLEU });
  couverture.addText("ESME Executive Education", { x: 0.8, y: 6.5, w: 7, h: 0.4, fontFace: POLICE, fontSize: 12, bold: true, color: NUIT });
  couverture.addText("Maîtrise · Terrain · Opérationnalité", { x: 9.0, y: 6.4, w: 4, h: 0.5, fontFace: POLICE, fontSize: 14, bold: true, color: "FFFFFF" });

  // ---- Sommaire ----
  const sommaire = pptx.addSlide({ masterName: "ESME" });
  titre(pptx, sommaire, "Programme de la formation");
  const hauteurLigne = Math.min(0.95, 5.0 / Math.max(1, d.plan.length));
  d.plan.forEach((m, i) => {
    const y = 1.65 + i * hauteurLigne;
    sommaire.addShape(pptx.ShapeType.ellipse, { x: 0.8, y: y + 0.05, w: 0.55, h: 0.55, fill: { color: FRAMBOISE } });
    sommaire.addText(String(i + 1), { x: 0.8, y: y + 0.05, w: 0.55, h: 0.55, fontFace: POLICE, fontSize: 18, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
    sommaire.addText([
      { text: d.parties[i]?.titre ?? m.titre, options: { bold: true, color: NUIT, fontSize: 18, breakLine: true } },
      { text: `${m.duree_heures.toLocaleString("fr-FR")} h`, options: { color: BLEU, fontSize: 13 } },
    ], { x: 1.55, y, w: 10.5, h: hauteurLigne, fontFace: POLICE, valign: "top", fit: "shrink" });
  });

  // ---- Modules ----
  d.parties.forEach((partie, i) => {
    const m = d.plan[i];
    const inter = pptx.addSlide();
    inter.background = { color: BLEU };
    inter.addImage({ data: trame, x: 9.4, y: 0, w: 3.93, h: H, transparency: 70 });
    inter.addImage({ data: logoBlanc, x: 0.8, y: 0.6, w: 0.64, h: 0.8 });
    inter.addText(`MODULE ${i + 1}`, { x: 0.8, y: 1.9, w: 8, h: 0.5, fontFace: POLICE, fontSize: 18, bold: true, color: ROSE, charSpacing: 4 });
    inter.addText(partie.titre, { x: 0.8, y: 2.4, w: 8.4, h: 1.6, fontFace: POLICE, fontSize: 36, bold: true, color: "FFFFFF", valign: "top", fit: "shrink" });
    inter.addShape(pptx.ShapeType.rect, { x: 0.8, y: 4.15, w: 1.2, h: 0.07, fill: { color: FRAMBOISE } });
    if (partie.objectifs.length) {
      inter.addText(
        [
          { text: "À l’issue de ce module, vous saurez :", options: { bold: true, breakLine: true } },
          ...partie.objectifs.map((o) => ({ text: o, options: { bullet: { code: "25A0" }, breakLine: true } })),
        ],
        { x: 0.8, y: 4.4, w: 8.4, h: 2.4, fontFace: POLICE, fontSize: 15, color: "FFFFFF", valign: "top", paraSpaceAfter: 4, fit: "shrink" },
      );
    }
    if (m) inter.addText(`${m.duree_heures.toLocaleString("fr-FR")} h`, { x: 10.0, y: 6.4, w: 2.8, h: 0.5, fontFace: POLICE, fontSize: 20, bold: true, color: "FFFFFF", align: "right" });
    for (const diapo of partie.diapositives) diapositive(pptx, diapo);
  });

  // ---- Clôture ----
  const fin = pptx.addSlide();
  fin.background = { color: NUIT };
  fin.addImage({ data: trame, x: 9.4, y: 0, w: 3.93, h: H, transparency: 75 });
  fin.addImage({ data: logoBlanc, x: 0.8, y: 0.6, w: 0.8, h: 1.0 });
  fin.addText("Merci de votre participation", { x: 0.8, y: 2.2, w: 9, h: 1.0, fontFace: POLICE, fontSize: 36, bold: true, color: "FFFFFF" });
  fin.addShape(pptx.ShapeType.rect, { x: 0.8, y: 3.3, w: 1.2, h: 0.07, fill: { color: FRAMBOISE } });
  fin.addText(
    [
      { text: "Évaluation des acquis et questionnaire de satisfaction à compléter avant de partir.", options: { breakLine: true } },
      { text: d.mentions.contact, options: { breakLine: true } },
      { text: `Référente handicap : ${d.mentions.referente_handicap} – ${d.mentions.contact_handicap}`, options: { breakLine: true } },
      { text: `ESME Executive Education · NDA ${d.mentions.nda} · ${d.mentions.nda_mention}`, options: { fontSize: 11, color: ROSE } },
    ],
    { x: 0.8, y: 3.6, w: 9.5, h: 2.6, fontFace: POLICE, fontSize: 15, color: "FFFFFF", valign: "top", paraSpaceAfter: 8 },
  );

  return (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
}

type Diapositive = ReturnType<PptxGenJS["addSlide"]>;

function titre(pptx: PptxGenJS, s: Diapositive, texte: string, couleur = NUIT) {
  s.addText(texte, { x: 0.6, y: 0.35, w: 12.1, h: 0.9, fontFace: POLICE, fontSize: 28, bold: true, color: couleur, valign: "bottom", fit: "shrink" });
  s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.3, w: 1.0, h: 0.06, fill: { color: FRAMBOISE } });
}

function aRetenir(pptx: PptxGenJS, s: Diapositive, texte: string) {
  if (!texte.trim()) return;
  s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 5.75, w: 12.1, h: 0.85, fill: { color: SABLE } });
  s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 5.75, w: 0.1, h: 0.85, fill: { color: FRAMBOISE } });
  s.addText([{ text: "À retenir  ", options: { bold: true, color: FRAMBOISE_FONCE } }, { text: texte, options: { color: NUIT } }], {
    x: 0.85, y: 5.75, w: 11.7, h: 0.85, fontFace: POLICE, fontSize: 15, valign: "middle", fit: "shrink",
  });
}

const puces = (points: string[], couleur = NUIT) =>
  points.map((p) => ({ text: p, options: { bullet: { code: "25A0", indent: 18 }, color: couleur, breakLine: true } }));

function diapositive(pptx: PptxGenJS, d: Diapo) {
  const s = pptx.addSlide({ masterName: "ESME" });
  const bas = d.a_retenir.trim() ? 5.55 : 6.55; // limite basse du contenu
  switch (d.type) {
    case "etapes": {
      titre(pptx, s, d.titre);
      const n = Math.max(1, Math.min(6, d.points.length));
      const ecart = 0.2;
      const w = (12.1 - ecart * (n - 1)) / n;
      d.points.slice(0, 6).forEach((p, i) => {
        const [libelle, ...reste] = p.split(" : ");
        const x = 0.6 + i * (w + ecart);
        s.addShape(pptx.ShapeType.rect, { x, y: 1.75, w, h: bas - 1.9, fill: { color: i % 2 ? CREME : SABLE } });
        s.addShape(pptx.ShapeType.ellipse, { x: x + 0.2, y: 1.95, w: 0.6, h: 0.6, fill: { color: FRAMBOISE } });
        s.addText(String(i + 1), { x: x + 0.2, y: 1.95, w: 0.6, h: 0.6, fontFace: POLICE, fontSize: 20, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
        s.addText(
          reste.length
            ? [{ text: libelle, options: { bold: true, color: BLEU, fontSize: 16, breakLine: true } }, { text: reste.join(" : "), options: { color: NUIT, fontSize: 14 } }]
            : [{ text: p, options: { color: NUIT, fontSize: 15 } }],
          { x: x + 0.15, y: 2.75, w: w - 0.3, h: bas - 3.0, fontFace: POLICE, valign: "top", paraSpaceAfter: 6, fit: "shrink" },
        );
      });
      break;
    }
    case "comparaison": {
      titre(pptx, s, d.titre);
      const [g, dr] = [d.intitules_colonnes[0] ?? "", d.intitules_colonnes[1] ?? ""];
      [[g, d.points, BLEU], [dr, d.colonne_droite, FRAMBOISE_FONCE]].forEach(([intitule, liste, couleur], i) => {
        const x = 0.6 + i * 6.2;
        s.addShape(pptx.ShapeType.rect, { x, y: 1.7, w: 5.9, h: 0.65, fill: { color: couleur as string } });
        s.addText(intitule as string, { x: x + 0.2, y: 1.7, w: 5.5, h: 0.65, fontFace: POLICE, fontSize: 18, bold: true, color: "FFFFFF", valign: "middle" });
        s.addShape(pptx.ShapeType.rect, { x, y: 2.35, w: 5.9, h: bas - 2.5, fill: { color: CREME } });
        s.addText(puces(liste as string[]), { x: x + 0.2, y: 2.5, w: 5.5, h: bas - 2.8, fontFace: POLICE, fontSize: 16, valign: "top", paraSpaceAfter: 8, fit: "shrink" });
      });
      break;
    }
    case "exemple": {
      titre(pptx, s, d.titre);
      s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.7, w: 12.1, h: bas - 1.85, fill: { color: CREME } });
      s.addText("CAS DE TERRAIN", { x: 0.9, y: 1.85, w: 6, h: 0.4, fontFace: POLICE, fontSize: 12, bold: true, color: FRAMBOISE_FONCE, charSpacing: 3 });
      s.addText(d.points.map((p, i) => ({ text: p, options: { breakLine: i < d.points.length - 1 } })), {
        x: 0.9, y: 2.3, w: 11.5, h: bas - 2.6, fontFace: POLICE, fontSize: 18, color: NUIT, valign: "top", paraSpaceAfter: 10, fit: "shrink",
      });
      break;
    }
    case "chiffres": {
      titre(pptx, s, d.titre);
      const n = Math.max(1, Math.min(4, d.points.length));
      const w = 12.1 / n;
      d.points.slice(0, 4).forEach((p, i) => {
        const [valeur, ...legende] = p.split("|");
        const x = 0.6 + i * w;
        s.addText(valeur.trim(), { x, y: 2.0, w: w - 0.3, h: 1.4, fontFace: POLICE, fontSize: 44, bold: true, color: FRAMBOISE_FONCE, align: "center", valign: "bottom", fit: "shrink" });
        s.addShape(pptx.ShapeType.rect, { x: x + w / 2 - 0.5, y: 3.55, w: 0.85, h: 0.05, fill: { color: BLEU } });
        s.addText(legende.join("|").trim(), { x, y: 3.75, w: w - 0.3, h: bas - 3.9, fontFace: POLICE, fontSize: 15, color: NUIT, align: "center", valign: "top", fit: "shrink" });
      });
      break;
    }
    case "activite": {
      s.addShape(pptx.ShapeType.rect, { x: 0.12, y: 0, w: L - 0.12, h: 1.45, fill: { color: FRAMBOISE } });
      s.addText(`ACTIVITÉ${d.duree_minutes ? ` · ${d.duree_minutes} min` : ""}`, { x: 0.6, y: 0.2, w: 8, h: 0.4, fontFace: POLICE, fontSize: 13, bold: true, color: NUIT, charSpacing: 3 });
      s.addText(d.titre, { x: 0.6, y: 0.55, w: 12.1, h: 0.8, fontFace: POLICE, fontSize: 26, bold: true, color: "FFFFFF", valign: "middle", fit: "shrink" });
      s.addText(
        d.points.map((p, i) => ({ text: p, options: { bullet: { type: "number" }, color: NUIT, breakLine: i < d.points.length - 1 } })),
        { x: 0.6, y: 1.8, w: 12.1, h: bas - 1.95, fontFace: POLICE, fontSize: 18, valign: "top", paraSpaceAfter: 10, fit: "shrink" },
      );
      break;
    }
    case "synthese": {
      s.background = { color: BLEU };
      s.addText(d.titre, { x: 0.6, y: 0.35, w: 12.1, h: 0.9, fontFace: POLICE, fontSize: 28, bold: true, color: "FFFFFF", valign: "bottom", fit: "shrink" });
      s.addShape(pptx.ShapeType.rect, { x: 0.6, y: 1.3, w: 1.0, h: 0.06, fill: { color: FRAMBOISE } });
      s.addText(
        d.points.map((p, i) => ({ text: p, options: { bullet: { code: "2713" }, color: "FFFFFF", breakLine: i < d.points.length - 1 } })),
        { x: 0.6, y: 1.7, w: 12.1, h: 4.9, fontFace: POLICE, fontSize: 19, valign: "top", paraSpaceAfter: 12, fit: "shrink" },
      );
      if (d.a_retenir.trim()) s.addText(d.a_retenir, { x: 0.6, y: 6.0, w: 12.1, h: 0.6, fontFace: POLICE, fontSize: 15, italic: true, color: ROSE });
      s.addNotes(d.notes);
      return;
    }
    default: {
      titre(pptx, s, d.titre);
      s.addText(puces(d.points), { x: 0.6, y: 1.7, w: 12.1, h: bas - 1.85, fontFace: POLICE, fontSize: 20, valign: "top", paraSpaceAfter: 12, fit: "shrink" });
    }
  }
  aRetenir(pptx, s, d.a_retenir);
  s.addNotes(d.notes);
}
