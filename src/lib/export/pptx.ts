import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { Fiche } from "@/lib/fiche/schema";
import type { Mentions } from "@/components/fiche-catalogue";
import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION } from "@/lib/fiche/regles";
import {
  courriel, dateFiche, dureeFiche, EVALUATION_FICHE, methodesFiche, prerequisFiche, programmeFiche, RESSOURCES_FICHE,
} from "@/lib/fiche/presentation";

/**
 * Fiche programme en PowerPoint, sur le modèle ESME « Fiche Prog » lui-même
 * (sources/modele-fiche-prog.pptx, nettoyé de ses métadonnées) : mêmes masques, icônes,
 * bandeau du domaine, polices et niveaux de texte. Seul le texte des zones est remplacé,
 * ce qui laisse la fiche modifiable dans PowerPoint comme une fiche faite à la main.
 */

const MODELE = path.join(process.cwd(), "sources", "modele-fiche-prog.pptx");

/** Disposition du recto selon le domaine (bandeau et visuel du modèle). */
const DISPOSITIONS: [RegExp, number][] = [
  [/^IA/, 2],
  [/^ROB/, 3],
  [/^CYB/, 4],
  [/^(RES|TEL)/, 5],
  [/^BIO/, 6],
  [/^(ENR|PV|SGRID|STK|HT|ENRJ|DATAC)/, 7],
  [/^(SE|EMB)/, 8],
];

export function dispositionRecto(thematique: string): number {
  return DISPOSITIONS.find(([motif]) => motif.test(thematique.toUpperCase()))?.[1] ?? 1;
}

const echapper = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

type Ligne = { niveau: number; texte: string; label?: string; brut?: string };

/** Paragraphe au niveau de texte du masque ; le gras du libellé reprend celui des « Infos utiles ». */
function paragraphe(l: Ligne): string {
  if (l.brut) return l.brut;
  const pPr = l.niveau ? `<a:pPr lvl="${l.niveau}"/>` : "";
  const label = l.label ? `<a:r><a:rPr lang="fr-FR" b="1" dirty="0"/><a:t>${echapper(l.label)}</a:t></a:r>` : "";
  const texte = l.texte ? `<a:r><a:rPr lang="fr-FR" ${l.label ? 'b="0" ' : ""}dirty="0"/><a:t>${echapper(l.texte)}</a:t></a:r>` : "";
  return `<a:p>${pPr}${label}${texte}<a:endParaRPr lang="fr-FR" dirty="0"/></a:p>`;
}

/** Lignes estimées d'un texte (largeur de zone en caractères), pour ajuster la taille si besoin. */
function lignesEstimees(paras: string[], largeur: number): number {
  return paras.reduce((n, p) => {
    const t = [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("");
    return n + Math.max(1, Math.ceil(t.length / largeur));
  }, 0);
}

type Zone = {
  /** Nom de la forme dans le modèle. */
  nom: string;
  /** Paragraphes du modèle conservés tels quels en tête (titre de rubrique, sous-titres). */
  garder: number;
  lignes: Ligne[];
  /** Largeur utile en caractères (estimation) ; présente si la zone peut déborder. */
  largeur?: number;
};

/** Remplace le texte d'une zone, en gardant ses premiers paragraphes (mise en forme du modèle). */
function remplirZone(xml: string, z: Zone): string {
  const debut = xml.indexOf(`name="${z.nom}"`);
  if (debut < 0) throw new Error(`Zone absente du modèle : ${z.nom}`);
  const ouverture = xml.lastIndexOf("<p:sp>", debut);
  const fin = xml.indexOf("</p:sp>", debut) + "</p:sp>".length;
  const forme = xml.slice(ouverture, fin);

  const corps = forme.match(/<p:txBody>([\s\S]*?)<\/p:txBody>/)!;
  const entete = corps[1].match(/^[\s\S]*?<a:lstStyle\/>|^[\s\S]*?<\/a:lstStyle>/)![0];
  const anciens = corps[1].slice(entete.length).match(/<a:p>[\s\S]*?<\/a:p>|<a:p\/>/g) ?? [];
  const neufs = [...anciens.slice(0, z.garder), ...z.lignes.map(paragraphe)];

  let tete = entete;
  if (z.largeur) {
    // Le modèle tient dans sa zone : au-delà, réduction proportionnelle (comme l'ajustement automatique de PowerPoint).
    const rapport = lignesEstimees(anciens, z.largeur) / lignesEstimees(neufs, z.largeur);
    if (rapport < 1) {
      const echelle = Math.max(55, Math.floor(rapport * 100));
      const ajustement = `<a:normAutofit fontScale="${echelle * 1000}" lnSpcReduction="${echelle < 80 ? 20000 : 10000}"/>`;
      tete = /<a:noAutofit\/>|<a:normAutofit[^>]*\/>/.test(tete)
        ? tete.replace(/<a:noAutofit\/>|<a:normAutofit[^>]*\/>/, ajustement)
        : tete.replace(/<a:bodyPr\/>/, `<a:bodyPr>${ajustement}</a:bodyPr>`).replace(/<a:bodyPr([^>]*[^/])>(?!<a:normAutofit)/, `<a:bodyPr$1>${ajustement}`);
    }
  }
  const nouvelleForme = forme.replace(corps[0], `<p:txBody>${tete}${neufs.join("")}</p:txBody>`);
  return xml.slice(0, ouverture) + nouvelleForme + xml.slice(fin);
}

/** Premier paragraphe du modèle, texte remplacé (titre de la formation, réf., date). */
function remplacerTexte(paragrapheModele: string, texte: string): string {
  const runs = paragrapheModele.match(/<a:r>[\s\S]*?<\/a:r>/g) ?? [];
  const premier = runs[0]?.replace(/<a:t>[^<]*<\/a:t>/, `<a:t>${echapper(texte)}</a:t>`) ?? "";
  return paragrapheModele.replace(/<a:r>[\s\S]*<\/a:r>/, premier);
}

function paragraphesDe(xml: string, nom: string): string[] {
  const debut = xml.indexOf(`name="${nom}"`);
  const forme = xml.slice(debut, xml.indexOf("</p:sp>", debut));
  return forme.match(/<a:p>[\s\S]*?<\/a:p>|<a:p\/>/g) ?? [];
}

export async function ficheVersPptx(
  fiche: Fiche,
  reference: string | null,
  mentions: Mentions,
  majLe?: string,
): Promise<Buffer> {
  const zip = await JSZip.loadAsync(readFileSync(MODELE));
  const contact = courriel(mentions.contact);

  // Recto : disposition du domaine
  const rels = "ppt/slides/_rels/slide1.xml.rels";
  const relsXml = await zip.file(rels)!.async("string");
  zip.file(rels, relsXml.replace(/slideLayout\d+\.xml/, `slideLayout${dispositionRecto(fiche.thematique)}.xml`));

  let recto = await zip.file("ppt/slides/slide1.xml")!.async("string");
  const titre = paragraphesDe(recto, "Espace réservé du texte 3");
  recto = remplirZone(recto, {
    nom: "Espace réservé du texte 3", garder: 0,
    lignes: [
      { niveau: 0, texte: "", brut: remplacerTexte(titre[0], fiche.titre) },
      { niveau: 0, texte: "", brut: remplacerTexte(titre[1], `Réf : ${reference ?? "à attribuer"}`) },
    ],
  });
  recto = remplirZone(recto, { nom: "Espace réservé du texte 1", garder: 1, largeur: 45, lignes: [{ niveau: 4, texte: fiche.public_cible }] });
  recto = remplirZone(recto, { nom: "Espace réservé du texte 13", garder: 1, lignes: [{ niveau: 3, texte: dureeFiche(fiche.duree_jours) }] });
  recto = remplirZone(recto, { nom: "Espace réservé du texte 14", garder: 1, lignes: [{ niveau: 3, texte: fiche.modalite }] });
  recto = remplirZone(recto, {
    nom: "Espace réservé du texte 12", garder: 1, largeur: 45,
    lignes: prerequisFiche(fiche).map((p) => ({ niveau: 4, texte: p })),
  });
  recto = remplirZone(recto, { nom: "Espace réservé du texte 15", garder: 1, lignes: [{ niveau: 3, texte: `Tarif communiqué sur demande à ${contact}` }] });

  const objectifs = paragraphesDe(recto, "Espace réservé du texte 2");
  recto = remplirZone(recto, {
    nom: "Espace réservé du texte 2", garder: 2, largeur: 70,
    lignes: [
      { niveau: 3, texte: fiche.objectif_general },
      { niveau: 0, texte: "", brut: objectifs[3] }, // interligne du modèle
      { niveau: 0, texte: "", brut: remplacerTexte(objectifs[4], `Objectifs pédagogiques ${INTRO_OBJECTIFS}`) },
      ...fiche.objectifs.map((o) => ({ niveau: 4, texte: o })),
    ],
  });
  recto = remplirZone(recto, {
    nom: "Espace réservé du texte 16", garder: 1, largeur: 70,
    lignes: [
      { niveau: 2, texte: INTRO_METHODES },
      ...methodesFiche(fiche).map((m) => ({ niveau: 4, texte: m })),
      ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention
        ? [{ niveau: 3, texte: fiche.plateau_technique.mention }]
        : []),
    ],
  });
  recto = remplirZone(recto, {
    nom: "Espace réservé du texte 17", garder: 1,
    lignes: [{ niveau: 3, texte: EVALUATION_FICHE.intro }, ...EVALUATION_FICHE.elements.map((e) => ({ niveau: 4, texte: e }))],
  });
  zip.file("ppt/slides/slide1.xml", recto);

  // Verso
  let verso = await zip.file("ppt/slides/slide2.xml")!.async("string");
  verso = remplirZone(verso, {
    nom: "Espace réservé du texte 6", garder: 1,
    lignes: [{ niveau: 3, texte: RESSOURCES_FICHE.intro }, ...RESSOURCES_FICHE.elements.map((e) => ({ niveau: 4, texte: e }))],
  });
  verso = remplirZone(verso, {
    nom: "Espace réservé du texte 7", garder: 1,
    lignes: [{
      niveau: 4,
      texte: `Nos formations sont accessibles à tous ; en cas de besoin spécifique (notamment situation de handicap), merci de nous contacter à ${mentions.contact_handicap} afin d’adapter les modalités pédagogiques.`,
    }],
  });
  verso = remplirZone(verso, {
    nom: "Espace réservé du texte 8", garder: 1,
    lignes: [
      { niveau: 4, label: "Modalités d’accès : ", texte: `pour vous inscrire et nous écrire : ${contact}` },
      { niveau: 4, label: "Délais d’accès : ", texte: "sur demande à minima 2 semaines avant la date souhaitée en fonction des disponibilités des formateurs." },
      { niveau: 4, label: "Référent pédagogique : ", texte: `Responsable pédagogique : ${mentions.referente_handicap} – ${mentions.contact_handicap}` },
    ],
  });

  const prog = paragraphesDe(verso, "Espace réservé du texte 2");
  const interligne = prog[10]; // ligne vide de niveau 1 entre deux séquences
  const titreSequence = (t: string) => remplacerTexte(prog[1], t);
  const titreFinal = (t: string) => remplacerTexte(prog[21], t);
  const sequences = programmeFiche(fiche);
  verso = remplirZone(verso, {
    nom: "Espace réservé du texte 2", garder: 1, largeur: 75,
    lignes: [
      ...sequences.flatMap((s, i): Ligne[] => [
        ...(i ? [{ niveau: 0, texte: "", brut: interligne }] : []),
        { niveau: 0, texte: "", brut: titreSequence(s.titre) },
        ...(s.intro ? [{ niveau: 3, texte: s.intro }] : []),
        ...s.points.map((p) => ({ niveau: 4, texte: p.texte, label: p.label ? `${p.label} : ` : undefined })),
      ]),
      { niveau: 0, texte: "", brut: interligne },
      { niveau: 0, texte: "", brut: titreFinal(LIGNE_EVALUATION) },
      ...(fiche.les_plus.length
        ? [
            { niveau: 0, texte: "", brut: prog[22] },
            { niveau: 0, texte: "", brut: titreFinal("Les +") },
            ...fiche.les_plus.map((p) => ({ niveau: 4, texte: p })),
          ]
        : []),
    ],
  });

  const pied = paragraphesDe(verso, "Espace réservé du texte 18");
  verso = remplirZone(verso, {
    nom: "Espace réservé du texte 18", garder: 0,
    lignes: [
      { niveau: 0, texte: "", brut: remplacerTexte(pied[0], majLe ? `Dernière mise à jour ${dateFiche(majLe)}` : "") },
      {
        niveau: 0, texte: "",
        brut: `<a:p><a:r><a:rPr lang="fr-FR" sz="600" dirty="0"/><a:t>${echapper(`NDA ${mentions.nda} – ${mentions.nda_mention}. Référente handicap : ${mentions.referente_handicap}.`)}</a:t></a:r></a:p>`,
      },
    ],
  });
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
