import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { Fiche } from "@/lib/fiche/schema";
import type { Mentions } from "@/components/fiche-catalogue";
import {
  ACCES_MODELE, EVALUATION_MODELE, INTERVENANTS_DEFAUT, SIGNATURE_MODELE, SOUS_TITRE_OBJECTIFS,
  courriel, dureeCourte, elementFiche, lieuFiche, methodesFiche, moisFiche, prerequisFiche, programmeFiche, propositionFiche,
  type ElementFiche,
} from "@/lib/fiche/presentation";

/**
 * Fiche programme en PowerPoint, sur le modèle ESME « Fiche Prog » de la fiche IA 100X21
 * (sources/modele-fiche-prog.pptx, nettoyé de ses métadonnées et de son texte) : mêmes
 * masques, trame, icônes et blocs. Chaque paragraphe reprend la mise en forme explicite du
 * modèle (titres roses 10 pt, texte 9 pt, interligne 11,5 pt, puces roses), et les blocs
 * sont replacés selon la longueur du texte, comme on le ferait à la main. La fiche reste
 * modifiable dans PowerPoint.
 */

const MODELE = path.join(process.cwd(), "sources", "modele-fiche-prog.pptx");
const EMU = 360000; // par cm
const PT = 2.54 / 72; // cm par point

const echapper = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Style = "titre" | "sous" | "valeur" | "texte" | "puce";
type Run = { texte: string; gras?: boolean; italique?: boolean };
export type Para = { style: Style; runs: Run[]; avant?: number };
type Couleur = "bg1" | "tx1";

const p = (style: Style, texte: string, avant?: number): Para => ({ style, runs: [{ texte }], avant });
const puce = (e: ElementFiche): Para => ({
  style: "puce",
  runs: e.label ? [{ texte: `${e.label} : `, gras: true }, { texte: e.texte }] : [{ texte: e.texte }],
});
const libelle = (label: string, texte: string): Para => ({ style: "texte", runs: [{ texte: `${label} : `, gras: true }, { texte }] });

/** Taille (centièmes de pt), interligne et espace avant (pt) de chaque niveau, relevés dans le modèle. */
const STYLES: Record<Style, { sz: number; ligne: number; avant: number }> = {
  titre: { sz: 1000, ligne: 13, avant: 0 },
  sous: { sz: 850, ligne: 11.5, avant: 3 },
  valeur: { sz: 900, ligne: 11.5, avant: 0 },
  texte: { sz: 900, ligne: 11.5, avant: 0 },
  puce: { sz: 900, ligne: 11.5, avant: 0 },
};

/** Paragraphe au style du modèle ; `k` réduit police et espacements quand le texte doit tenir dans son cadre. */
function paragraphe(para: Para, couleur: Couleur, k = 1): string {
  const s = STYLES[para.style];
  const avant = Math.round((para.avant ?? s.avant) * 100 * k);
  const espaces = `<a:lnSpc><a:spcPts val="${Math.round(s.ligne * 100 * k)}"/></a:lnSpc><a:spcBef><a:spcPts val="${avant}"/></a:spcBef><a:spcAft><a:spcPts val="${Math.round(150 * k)}"/></a:spcAft>`;
  const pPr = {
    titre: `<a:pPr marL="0" indent="0">${espaces}<a:buNone/></a:pPr>`,
    sous: `<a:pPr marL="9525" lvl="1" indent="0">${espaces}<a:buNone/></a:pPr>`,
    valeur: `<a:pPr marL="0" lvl="2" indent="0">${espaces}<a:buNone/></a:pPr>`,
    texte: `<a:pPr marL="0" lvl="3" indent="0">${espaces}<a:buNone/></a:pPr>`,
    puce: `<a:pPr marL="120650" lvl="4" indent="-120650">${espaces}<a:buClr><a:schemeClr val="tx2"/></a:buClr><a:buSzPct val="110000"/><a:buFont typeface="Arial" panose="020B0604020202020204" pitchFamily="34" charset="0"/><a:buChar char="&#8226;"/></a:pPr>`,
  }[para.style];
  const runs = para.runs.filter((r) => r.texte).map((r) => {
    const gras = para.style === "titre" || para.style === "sous" || para.style === "valeur" || r.gras;
    const attrs = para.style === "titre" ? ' cap="all" spc="100"' : para.style === "sous" ? ' cap="all" spc="60"' : "";
    const teinte = para.style === "titre" ? "tx2" : couleur;
    const rPr = `<a:rPr lang="fr-FR" sz="${Math.round(s.sz * k)}" b="${gras ? 1 : 0}" i="${r.italique ? 1 : 0}"${attrs} dirty="0"><a:solidFill><a:schemeClr val="${teinte}"/></a:solidFill><a:latin typeface="+mn-lt"/><a:cs typeface="+mn-cs"/></a:rPr>`;
    const espace = /^\s|\s$/.test(r.texte) ? ' xml:space="preserve"' : "";
    return `<a:r>${rPr}<a:t${espace}>${echapper(r.texte)}</a:t></a:r>`;
  });
  return `<a:p>${pPr}${runs.join("")}</a:p>`;
}

// ---- Estimation de la hauteur du texte, avec les chasses d'Arial (en em) ----

const CHASSES: Record<string, number> = {
  a: 0.556, b: 0.556, c: 0.5, d: 0.556, e: 0.556, f: 0.278, g: 0.556, h: 0.556, i: 0.222, j: 0.222, k: 0.5, l: 0.222, m: 0.833,
  n: 0.556, o: 0.556, p: 0.556, q: 0.556, r: 0.333, s: 0.5, t: 0.278, u: 0.556, v: 0.5, w: 0.722, x: 0.5, y: 0.5, z: 0.5,
  " ": 0.278, ".": 0.278, ",": 0.278, ";": 0.278, ":": 0.278, "'": 0.191, "’": 0.222, "-": 0.333, "–": 0.556, "(": 0.333, ")": 0.333,
  "!": 0.278, "/": 0.278, "«": 0.556, "»": 0.556, I: 0.278, J: 0.5, M: 0.833, W: 0.944, "&": 0.667, "%": 0.889, "€": 0.556,
};

function chasse(c: string): number {
  const base = c.normalize("NFD")[0];
  if (CHASSES[c] !== undefined) return CHASSES[c];
  if (CHASSES[base] !== undefined) return CHASSES[base];
  if (/[0-9]/.test(base)) return 0.556;
  if (/[A-Z]/.test(base)) return 0.667;
  return 0.556;
}

/** Nombre de lignes d'un paragraphe, coupé aux mots, dans une largeur de texte donnée (cm). */
export function lignesParagraphe(para: Para, largeur: number): number {
  const s = STYLES[para.style];
  const taille = (s.sz / 100) * PT; // cm par em
  const capitales = para.style === "titre" || para.style === "sous";
  const espacement = para.style === "titre" ? 1 * PT : para.style === "sous" ? 0.6 * PT : 0;
  const utile = largeur - (para.style === "puce" ? 0.335 : 0);
  const mesurer = (mot: string, gras: boolean) =>
    [...(capitales ? mot.toUpperCase() : mot)].reduce((l, c) => l + chasse(c) * taille * (gras ? 1.07 : 1) + espacement, 0);
  const mots = para.runs.flatMap((r) => {
    const gras = !!r.gras || ["titre", "sous", "valeur"].includes(para.style);
    return r.texte.split(/\s+/).filter(Boolean).map((m) => mesurer(m, gras));
  });
  const espace = chasse(" ") * taille + espacement;
  let lignes = 1;
  let courant = 0;
  for (const m of mots) {
    if (courant && courant + espace + m > utile) {
      lignes++;
      courant = m;
    } else courant += (courant ? espace : 0) + m;
  }
  return lignes;
}

/** Hauteur (cm) d'une zone de texte de largeur donnée : marges intérieures (0,254 × 0,127 cm) + paragraphes. */
export function hauteurTexte(paras: Para[], largeur: number): number {
  return 0.254 + paras.reduce((h, para) => {
    const s = STYLES[para.style];
    return h + (lignesParagraphe(para, largeur - 0.508) * s.ligne + (para.avant ?? s.avant) + 1.5) * PT;
  }, 0);
}

// ---- Manipulation du XML des diapositives ----

/** Bornes de l'élément <p:{balise}> qui porte le nom donné. */
function bornes(xml: string, nom: string, balise: "sp" | "pic" | "grpSp"): [number, number] {
  const i = xml.indexOf(`name="${nom}"`);
  if (i < 0) throw new Error(`Forme absente du modèle : ${nom}`);
  const debut = xml.lastIndexOf(`<p:${balise}>`, i);
  const fin = xml.indexOf(`</p:${balise}>`, i) + `</p:${balise}>`.length;
  return [debut, fin];
}

/**
 * Remplace le texte d'une forme. Avec `fige`, la taille du texte est déjà calculée pour tenir
 * dans le cadre (police réduite au besoin) : l'ajustement automatique du logiciel est coupé,
 * pour un rendu identique dans PowerPoint, Keynote et LibreOffice.
 */
function remplacerTexte(xml: string, nom: string, paras: string[], fige = false): string {
  const [debut, fin] = bornes(xml, nom, "sp");
  const forme = xml.slice(debut, fin);
  const corps = forme.match(/<p:txBody>([\s\S]*?)<\/p:txBody>/)!;
  let tete = corps[1].match(/^[\s\S]*?(<a:lstStyle\/>|<\/a:lstStyle>)/)![0];
  if (fige) {
    tete = /<a:noAutofit\/>|<a:normAutofit[^>]*\/>|<a:spAutoFit\/>/.test(tete)
      ? tete.replace(/<a:noAutofit\/>|<a:normAutofit[^>]*\/>|<a:spAutoFit\/>/, "<a:noAutofit/>")
      : tete.replace(/<a:bodyPr\/>/, "<a:bodyPr><a:noAutofit/></a:bodyPr>").replace(/(<a:bodyPr[^>]*[^/])>/, "$1><a:noAutofit/>");
  }
  return xml.slice(0, debut) + forme.replace(corps[0], `<p:txBody>${tete}${paras.join("")}</p:txBody>`) + xml.slice(fin);
}

function supprimer(xml: string, nom: string, balise: "sp" | "grpSp"): string {
  const [debut, fin] = bornes(xml, nom, balise);
  return xml.slice(0, debut) + xml.slice(fin);
}

const emu = (cm: number) => Math.round(cm * EMU);

/** Place une forme simple (icône ou zone de texte) : ordonnée et, si donnée, hauteur. */
function placer(xml: string, nom: string, balise: "sp" | "pic", y: number, hauteur?: number): string {
  const [debut, fin] = bornes(xml, nom, balise);
  let forme = xml.slice(debut, fin).replace(/(<a:off x="-?\d+" y=")-?\d+(")/, `$1${emu(y)}$2`);
  if (hauteur !== undefined) forme = forme.replace(/(<a:ext cx="\d+" cy=")\d+(")/, `$1${emu(hauteur)}$2`);
  return xml.slice(0, debut) + forme + xml.slice(fin);
}

/**
 * Place un bloc « icône + texte » groupé : le groupe descend en y et sa zone de texte prend
 * la hauteur donnée (le groupe garde une échelle 1:1 avec ses enfants).
 */
function placerGroupe(xml: string, groupe: string, texte: string, y: number, hauteurZone: number): string {
  const [debut, fin] = bornes(xml, groupe, "grpSp");
  const g = xml.slice(debut, fin);
  const chOffY = Number(g.match(/<a:chOff x="-?\d+" y="(-?\d+)"/)![1]);
  const iTexte = g.indexOf(`name="${texte}"`);
  const yTexte = Number(g.slice(iTexte).match(/<a:off x="-?\d+" y="(-?\d+)"/)![1]);
  const hGroupe = yTexte - chOffY + emu(hauteurZone);
  const avant = g.slice(0, iTexte)
    .replace(/(<p:grpSpPr>[\s\S]*?<a:off x="-?\d+" y=")-?\d+(")/, `$1${emu(y)}$2`)
    .replace(/(<p:grpSpPr>[\s\S]*?<a:ext cx="\d+" cy=")\d+(")/, `$1${hGroupe}$2`)
    .replace(/(<a:chExt cx="\d+" cy=")\d+(")/, `$1${hGroupe}$2`);
  const apres = g.slice(iTexte).replace(/(<a:ext cx="\d+" cy=")\d+(")/, `$1${emu(hauteurZone)}$2`);
  return xml.slice(0, debut) + avant + apres + xml.slice(fin);
}

type Bloc = { paras: Para[]; /** distance icône → zone de texte (cm) */ decalage: number };

/**
 * Répartit des blocs dans une colonne comme dans le modèle : écart entre blocs compris entre
 * `min` et `max` (cm) ; si le texte ne tient pas, la police est réduite (au plus de moitié).
 */
export function disposer(blocs: Bloc[], largeur: number, debut: number, fin: number, [min, max]: [number, number]) {
  const hauteurs = (echelle: number) => blocs.map((b) => hauteurTexte(b.paras, largeur / echelle) * echelle);
  const occupe = (h: number[]) => blocs.reduce((s, b, i) => s + b.decalage + h[i], 0);
  let echelle = 1;
  let h = hauteurs(1);
  // Marge de 4 % : les logiciels n'interlignent pas tous au point près.
  while (occupe(h) * 1.04 + min * (blocs.length - 1) > fin - debut && echelle > 0.5) {
    echelle = Math.round((echelle - 0.02) * 100) / 100;
    h = hauteurs(echelle);
  }
  const libre = fin - debut - occupe(h);
  const ecart = blocs.length > 1 ? Math.min(max, Math.max(min, libre / (blocs.length - 1))) : 0;
  let y = debut;
  const places = blocs.map((b, i) => {
    const place = { icone: y, texte: y + b.decalage, hauteur: h[i] };
    y += b.decalage + h[i] + ecart;
    return place;
  });
  return { places, echelle };
}

/** Contenu de chaque cadre de la fiche, au rythme du modèle (partagé par PowerPoint et Word). */
export function blocsFiche(fiche: Fiche, mentions: Mentions) {
  const contact = courriel(mentions.contact);
  const proposition = propositionFiche(fiche);
  const prerequis = prerequisFiche(fiche);
  const modalites = [
    fiche.modalite,
    ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention ? [fiche.plateau_technique.mention] : []),
  ];
  const suite = (fiche.suite_parcours ?? []).filter(Boolean);
  const bandeau: Para[] | null = proposition
    ? [
        p("titre", "Notre proposition pédagogique"),
        {
          style: "texte",
          runs: [{ texte: proposition.suite ? `${proposition.accroche} ` : proposition.accroche, gras: true, italique: true }, { texte: proposition.suite }],
        },
      ]
    : null;
  const gauche: { groupe: string; texte: string; paras: Para[] }[] = [
    { groupe: "Groupe 22", texte: "Espace réservé du texte 1", paras: [p("titre", "Public concerné"), p("texte", fiche.public_cible)] },
    {
      groupe: "Groupe 24", texte: "Espace réservé du texte 12",
      paras: [p("titre", "Prérequis"), ...(prerequis.length === 1 ? [p("texte", prerequis[0])] : prerequis.map((t) => puce({ texte: t })))],
    },
    { groupe: "Groupe 25", texte: "Espace réservé du texte 13", paras: [p("titre", "Durée"), p("valeur", dureeCourte(fiche.duree_jours))] },
    { groupe: "Groupe 27", texte: "Espace réservé du texte 14", paras: [p("titre", "Modalités"), ...modalites.map((t) => puce({ texte: t }))] },
    {
      groupe: "Groupe 29", texte: "Espace réservé du texte 15",
      paras: [p("titre", "Tarif"), p("valeur", "Sur demande"), p("texte", `Tarif communiqué sur demande à ${contact}`)],
    },
    { groupe: "Groupe extra1", texte: "Clone 902", paras: [p("titre", "Intervenants"), p("texte", fiche.intervenants?.trim() || INTERVENANTS_DEFAUT)] },
  ];
  const droite: { icone: string; texte: string; decalage: number; paras: Para[] }[] = [
    {
      icone: "Graphique 9", texte: "Espace réservé du texte 2", decalage: 1.36,
      paras: [
        p("titre", "Objectifs pédagogiques"), p("texte", fiche.objectif_general), p("sous", SOUS_TITRE_OBJECTIFS),
        ...fiche.objectifs.map((t) => puce({ texte: t })),
      ],
    },
    {
      icone: "Graphique 10", texte: "Espace réservé du texte 16", decalage: 1.3,
      paras: [p("titre", "Méthodes pédagogiques"), ...methodesFiche(fiche).map((m) => puce(elementFiche(m)))],
    },
    {
      icone: "Graphique 11", texte: "Espace réservé du texte 17", decalage: 1.34,
      paras: [p("titre", "Notre signature pédagogique"), ...SIGNATURE_MODELE.map(puce)],
    },
  ];
  const versoGauche: { groupe: string; texte: string; paras: Para[] }[] = [
    { groupe: "Groupe 1", texte: "Espace réservé du texte 6", paras: [p("titre", "Modalités d’évaluation"), ...EVALUATION_MODELE.map(puce)] },
    ...(suite.length
      ? [{ groupe: "Groupe 5", texte: "Espace réservé du texte 7", paras: [p("titre", "Suite de parcours"), ...suite.map((t) => puce({ texte: t }))] }]
      : []),
    {
      groupe: "Groupe 17", texte: "Espace réservé du texte 8",
      paras: [
        p("titre", "Accessibilité"),
        p("texte", "Accessible aux personnes en situation de handicap : nous contacter pour adapter les modalités."),
        libelle("Référente handicap", `${mentions.referente_handicap} – ${mentions.contact_handicap}`),
      ],
    },
    {
      groupe: "Groupe 19", texte: "Espace réservé du texte 9",
      paras: [p("titre", "Modalités et délais d’accès"), p("texte", ACCES_MODELE), libelle("Contact", mentions.contact.replace(/^nous contacter\s*:\s*/i, ""))],
    },
    { groupe: "Groupe 20", texte: "Espace réservé du texte 10", paras: [p("titre", "Lieu"), p("texte", lieuFiche(fiche.modalite))] },
  ];
  const programme: Para[] = [
    p("titre", "Programme"),
    ...programmeFiche(fiche).flatMap((s, i): Para[] => [
      p("sous", s.titre, i ? 4.5 : 0),
      ...(s.intro ? [p("texte", s.intro)] : []),
      ...s.points.map((pt) => puce({ label: pt.label, texte: pt.texte })),
    ]),
    ...(fiche.les_plus.length ? [p("titre", "Les +", 9), ...fiche.les_plus.map((t) => p("valeur", t))] : []),
  ];

  // Cadres fixes du modèle (cm) : le texte trop long est réduit pour y tenir, jamais au-delà.
  const dispositions = {
    bandeau: bandeau ? disposer([{ paras: bandeau, decalage: 0 }], 18.88, 4.47, 6.77, [0, 0]) : null,
    gauche: disposer(gauche.map((b) => ({ paras: b.paras, decalage: 0.71 })), 6.51, 7.28, 28.4, [0.27, 0.9]),
    droite: disposer(droite, 10.08, 7.22, 28.4, [0.33, 0.6]),
    versoGauche: disposer(versoGauche.map((b) => ({ paras: b.paras, decalage: 0.68 })), 6.51, 3.25, 27.3, [0.27, 0.9]),
    programme: disposer([{ paras: programme, decalage: 0 }], 10.08, 4.69, 4.69 + 22.32, [0, 0]),
  };
  return { bandeau, gauche, droite, versoGauche, programme, suite, dispositions };
}

export async function ficheVersPptx(
  fiche: Fiche,
  reference: string | null,
  mentions: Mentions,
  majLe?: string,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(readFileSync(MODELE));
  const { bandeau, gauche, droite, versoGauche, programme, suite, dispositions } = blocsFiche(fiche, mentions);
  const blanc = (paras: Para[], k = 1) => paras.map((x) => paragraphe(x, "bg1", k));
  const bleu = (paras: Para[], k = 1) => paras.map((x) => paragraphe(x, "tx1", k));

  // ---------------- Recto ----------------
  let recto = await zip.file("ppt/slides/slide1.xml")!.async("string");
  recto = remplacerTexte(recto, "Espace réservé du texte 3", [
    `<a:p><a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${echapper(fiche.titre)}</a:t></a:r></a:p>`,
    `<a:p><a:pPr lvl="2"/><a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${echapper(`Réf : ${reference ?? "à attribuer"}`)}</a:t></a:r></a:p>`,
  ]);

  if (bandeau) {
    // Bandeau fixe du modèle (4,47 → 6,77 cm) : il ne déborde jamais sur les colonnes.
    recto = remplacerTexte(recto, "Bandeau proposition", bleu(bandeau, dispositions.bandeau!.echelle), true);
    recto = placer(recto, "Bandeau proposition", "sp", 4.47, 2.3);
  } else {
    recto = supprimer(recto, "Bandeau proposition", "sp");
  }

  const g = dispositions.gauche;
  gauche.forEach((b, i) => {
    recto = remplacerTexte(recto, b.texte, blanc(b.paras, g.echelle), true);
    recto = placerGroupe(recto, b.groupe, b.texte, g.places[i].icone, g.places[i].hauteur);
  });

  const d = dispositions.droite;
  droite.forEach((b, i) => {
    recto = remplacerTexte(recto, b.texte, bleu(b.paras, d.echelle), true);
    recto = placer(recto, b.icone, "pic", d.places[i].icone);
    recto = placer(recto, b.texte, "sp", d.places[i].texte, d.places[i].hauteur);
  });
  zip.file("ppt/slides/slide1.xml", recto);

  // ---------------- Verso ----------------
  let verso = await zip.file("ppt/slides/slide2.xml")!.async("string");
  verso = remplacerTexte(verso, "Espace réservé du texte 3", [
    `<a:p><a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${echapper(reference ? `${reference} · ${fiche.titre}` : fiche.titre)}</a:t></a:r></a:p>`,
  ]);

  if (!suite.length) verso = supprimer(verso, "Groupe 5", "grpSp");
  const vg = dispositions.versoGauche;
  versoGauche.forEach((b, i) => {
    verso = remplacerTexte(verso, b.texte, blanc(b.paras, vg.echelle), true);
    verso = placerGroupe(verso, b.groupe, b.texte, vg.places[i].icone, vg.places[i].hauteur);
  });

  const prog = dispositions.programme;
  verso = remplacerTexte(verso, "Espace réservé du texte 2", bleu(programme, prog.echelle), true);

  verso = remplacerTexte(verso, "Espace réservé du texte 18", bleu([p("texte", `Mise à jour : ${moisFiche(majLe ?? new Date().toISOString())}`)]));
  verso = remplacerTexte(verso, "Espace réservé du pied de page 4", [
    `<a:p><a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${echapper(`ESME Executive Education · NDA ${mentions.nda}`)}</a:t></a:r><a:br><a:rPr lang="fr-FR"/></a:br><a:r><a:rPr lang="fr-FR" sz="700" b="0" dirty="0"/><a:t>${echapper(mentions.nda_mention)}</a:t></a:r></a:p>`,
  ]);
  zip.file("ppt/slides/slide2.xml", verso);

  zip.file(
    "docProps/core.xml",
    (await zip.file("docProps/core.xml")!.async("string")).replace(
      /<dc:title>.*?<\/dc:title>/,
      `<dc:title>${echapper(`${reference ?? ""} ${fiche.titre}`.trim())}</dc:title>`,
    ),
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
