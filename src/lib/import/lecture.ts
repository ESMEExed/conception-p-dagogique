import Papa from "papaparse";
import { analyserFiche, SAUT_DE_PAGE, type ChampsFiche } from "./document";
import { ligneEntetes, versTableau, type Cellule, type Tableau } from "./tableau";

/**
 * Lecture d'un fichier déposé. Tout est ramené à des feuilles « colonnes + lignes » :
 * - Excel : une feuille par onglet, en-tête détecté ;
 * - CSV : une feuille ;
 * - Word / PDF : une feuille « Fiches » dont chaque ligne est une fiche reconnue
 *   (une par page pour un PDF de catalogue), les colonnes étant directement des champs Forge.
 * Le fichier lui-même n'est pas conservé.
 */
export type TypeFichier = "xlsx" | "csv" | "docx" | "pdf";
export type Feuille = Tableau & { nom: string; entete: number; document?: boolean };
export type Lecture = { type: TypeFichier; feuilles: Feuille[] };

export const TAILLE_MAX = 4 * 1024 * 1024;

export class ErreurLecture extends Error {}

export function typeDe(nom: string): TypeFichier | null {
  const ext = nom.toLowerCase().split(".").pop();
  if (ext === "xlsx" || ext === "csv" || ext === "docx" || ext === "pdf") return ext;
  return null;
}

const COLONNES_FICHE: (keyof ChampsFiche)[] = [
  "ref",
  "titre",
  "sous_thematique",
  "duree",
  "modalite",
  "public_cible",
  "objectif_general",
  "objectifs",
  "prerequis",
  "methodes",
  "programme",
  "les_plus",
  "proposition",
  "intervenants",
  "suite_parcours",
];

function feuilleDeFiches(fiches: { numero: number; champs: ChampsFiche }[]): Feuille {
  return {
    nom: "Fiches",
    entete: 0,
    document: true,
    colonnes: COLONNES_FICHE,
    lignes: fiches.map(({ numero, champs }) => ({
      numero,
      valeurs: Object.fromEntries(COLONNES_FICHE.map((c) => [c, champs[c] ?? ""])),
    })),
  };
}

export async function lireFichier(nom: string, octets: Uint8Array, libellesThematiques: string[] = []): Promise<Lecture> {
  const type = typeDe(nom);
  if (!type) throw new ErreurLecture("Format non pris en charge : déposez un fichier .xlsx, .csv, .docx ou .pdf.");
  if (octets.byteLength > TAILLE_MAX) throw new ErreurLecture("Fichier trop volumineux (4 Mo au maximum).");

  try {
    switch (type) {
      case "xlsx": {
        const { default: lireExcel } = await import("read-excel-file/node");
        const onglets = (await lireExcel(Buffer.from(octets))) as { sheet: string; data: Cellule[][] }[];
        const feuilles = onglets
          .map(({ sheet, data }) => {
            const entete = ligneEntetes(data);
            return { nom: sheet, entete, ...versTableau(data, entete) };
          })
          .filter((f) => f.lignes.length);
        if (!feuilles.length) throw new ErreurLecture("Le classeur ne contient aucune ligne de données.");
        return { type, feuilles };
      }
      case "csv": {
        const texte = new TextDecoder("utf-8").decode(octets).replace(/^﻿/, "");
        const { data } = Papa.parse<string[]>(texte, { skipEmptyLines: "greedy", delimiter: "" });
        const entete = ligneEntetes(data);
        const tableau = versTableau(data, entete);
        if (!tableau.lignes.length) throw new ErreurLecture("Le fichier CSV ne contient aucune ligne de données.");
        return { type, feuilles: [{ nom: "CSV", entete, ...tableau }] };
      }
      case "docx": {
        const { default: mammoth } = await import("mammoth");
        const { value } = await mammoth.extractRawText({ buffer: Buffer.from(octets) });
        const champs = analyserFiche(value, "paragraphes", libellesThematiques);
        if (!champs) throw new ErreurLecture("Aucune fiche reconnue : le document doit comporter les rubriques d’une fiche (Objectifs pédagogiques, Prérequis, Programme…).");
        return { type, feuilles: [feuilleDeFiches([{ numero: 1, champs }])] };
      }
      case "pdf": {
        const { extractText, getDocumentProxy } = await import("unpdf");
        const pdf = await getDocumentProxy(new Uint8Array(octets));
        const { text } = await extractText(pdf, { mergePages: false });
        // Une page avec une réf. ouvre une fiche ; une page reconnue sans réf. (suite :
        // programme, Les +) complète la fiche précédente.
        const groupes: { numero: number; pages: string[] }[] = [];
        text.forEach((t, i) => {
          const champs = analyserFiche(t, "pdf", libellesThematiques);
          if (champs?.ref || (champs && !groupes.length)) groupes.push({ numero: i + 1, pages: [t] });
          else if (groupes.length && analyserFiche(t, "pdf", libellesThematiques, 1)) groupes.at(-1)!.pages.push(t);
        });
        const pages = groupes
          .map((g) => ({ numero: g.numero, champs: analyserFiche(g.pages.join(`\n${SAUT_DE_PAGE}\n`), "pdf", libellesThematiques) }))
          .filter((p): p is { numero: number; champs: ChampsFiche } => p.champs !== null && Boolean(p.champs.titre));
        if (!pages.length) {
          // Fiche sur plusieurs pages : on tente le document entier
          const champs = analyserFiche(text.join(`\n${SAUT_DE_PAGE}\n`), "pdf", libellesThematiques);
          if (!champs) throw new ErreurLecture("Aucune fiche reconnue dans ce PDF.");
          pages.push({ numero: 1, champs });
        }
        return { type, feuilles: [feuilleDeFiches(pages)] };
      }
    }
  } catch (e) {
    if (e instanceof ErreurLecture) throw e;
    throw new ErreurLecture(`Lecture du fichier impossible : ${e instanceof Error ? e.message : String(e)}`);
  }
}
