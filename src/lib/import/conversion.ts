import type { Fiche } from "@/lib/fiche/schema";
import { normaliser as normaliserFiche } from "@/lib/fiche/regles";
import { depuisTexte, LIBELLES_SECTIONS } from "@/lib/fiche/texte";
import { normaliser, type Cible, type Correspondances } from "./tableau";

/**
 * Conversion d'une ligne importée (cellules d'un tableau, ou champs d'une fiche lue
 * dans un Word / PDF) en fiche ESME. Aucun contenu n'est inventé : ce qui manque reste
 * vide et est signalé, pour être complété dans l'éditeur.
 */
export type Defauts = { thematique: string; catalogue: "socle" | "niche"; modalite: string };
export type ContexteConversion = { thematiques: { code: string; libelle: string }[]; defauts: Defauts };

export type Conversion =
  | { statut: "pret"; fiche: Fiche; ref: string | null; codeBase?: string; avertissements: string[] }
  | { statut: "ignoree"; message: string }
  | { statut: "erreur"; message: string };

/**
 * « IA300 », « ia-300 », « Réf. : IA 300 » → « IA 300 » ; code ESME d'une formation spécifique :
 * « IA 100 X2 », « ia100x2 » → « IA 100X2 ». Null si ce n'est pas une référence.
 */
export function normaliserRef(brute: string): string | null {
  const m = brute
    .replace(/^r[ée]f\.?\s*:?\s*/i, "")
    .trim()
    .match(/^([a-z]{2,6})\s*[- ]?\s*(\d{3})(?:\s*-?\s*x\s*0*([1-9]\d*))?$/i);
  return m ? `${m[1].toUpperCase()} ${m[2]}${m[3] ? `X${m[3]}` : ""}` : null;
}

/** « IA 100X » (sans numéro) → « IA 100 » : le code de base, le numéro reste à attribuer. */
function codeBaseSansNumero(brute: string): string | null {
  const m = brute.replace(/^r[ée]f\.?\s*:?\s*/i, "").trim().match(/^([a-z]{2,6})\s*[- ]?\s*(\d{3})\s*x$/i);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : null;
}

/** « ½ journée », « 0,5 », « 2 jours consécutifs », « 3 j » → nombre de jours ; null si illisible. */
export function lireDuree(brute: string): number | null {
  const t = normaliser(brute);
  if (!t) return null;
  if (/½|demi|1\/2/.test(t)) return 0.5;
  // « 7 heures (1 jour) » : le nombre accolé au mot « jour » prime
  const jours = t.match(/(\d+(?:[.,]\d+)?)\s*(jours?|journees?|j)\b/);
  if (jours) return Number(jours[1].replace(",", ".")) || null;
  const n = t.match(/\d+(?:[.,]\d+)?/);
  if (!n) return null;
  const valeur = Number(n[0].replace(",", "."));
  // « 1 journée (7 heures) » : le nombre de jours prime ; les heures seules sont converties
  if (!/jour|\bj\b|\dj\b/.test(t) && /\bh(eures?)?\b|\d\s*h\b/.test(t)) return Math.round((valeur / 7) * 2) / 2 || 0.5;
  return valeur > 0 ? valeur : null;
}

/** Valeur numérique de la colonne « heures » (ex. « 14 », « 14 h ») convertie en jours. */
const jourDepuisHeures = (brute: string) => {
  const n = brute.match(/\d+(?:[.,]\d+)?/);
  return n ? Math.max(0.5, Math.round((Number(n[0].replace(",", ".")) / 7) * 2) / 2) : null;
};

export function lireDispositifs(brute: string): Fiche["dispositifs"] {
  const t = normaliser(brute);
  const d: Fiche["dispositifs"] = [];
  if (/\binter\b/.test(t)) d.push("inter");
  if (/\bintra\b/.test(t)) d.push("intra");
  if (/\bpoei\b/.test(t)) d.push("poei");
  if (/reconversion|\bvae\b/.test(t)) d.push("reconversion_vae");
  return d;
}

/** Éléments de liste dans une cellule : une ligne par élément, ou « ; » / puces sur une seule ligne. */
function elements(texte: string): string[] {
  let items = depuisTexte("objectifs", texte) as string[];
  if (items.length === 1 && /;|\s•\s/.test(items[0])) items = items[0].split(/\s*(?:;|•)\s*/);
  return items.map((i) => i.replace(/^\(?\d{1,2}[.)]\s+/, "").trim()).filter(Boolean);
}

function programme(texte: string): Fiche["programme"] {
  if (!texte.trim()) return [];
  const balise = texte.split(/\r?\n/).some((l) => l.trim().startsWith("#"));
  // Sans titres de séquence : une seule séquence, chaque ligne devient un point
  const source = balise
    ? texte
    : `## Programme\n${texte
        .split(/\r?\n/)
        .map((l) => l.trim().replace(/^[-•·*]\s*/, ""))
        .filter(Boolean)
        .map((l) => `- ${l}`)
        .join("\n")}`;
  return depuisTexte("programme", source) as Fiche["programme"];
}

function thematique(valeurs: Partial<Record<Cible, string>>, ref: string | null, ctx: ContexteConversion): string | null {
  const codes = new Map(ctx.thematiques.map((t) => [t.code.toUpperCase(), t.code]));
  const parLibelle = (l: string) => {
    const n = normaliser(l).replace(/\s*[-–—]\s*/g, " - ");
    return ctx.thematiques.find((t) => normaliser(t.libelle).replace(/\s*[-–—]\s*/g, " - ") === n)?.code;
  };
  // Préfixe de la réf., même hors format (« IA 100X2 » → IA)
  const prefixe = ref?.split(" ")[0] ?? valeurs.ref?.replace(/^r[ée]f\.?\s*:?\s*/i, "").match(/^([a-z]{2,6})\s?-?\d/i)?.[1].toUpperCase();
  if (prefixe && codes.has(prefixe)) return codes.get(prefixe)!;
  const col = valeurs.thematique?.trim();
  if (col) {
    const code = codes.get(col.toUpperCase()) ?? parLibelle(col);
    if (code) return code;
  }
  if (valeurs.sous_thematique) {
    const code = parLibelle(valeurs.sous_thematique);
    if (code) return code;
  }
  return ctx.defauts.thematique || null;
}

const SECTIONS_ATTENDUES = ["public_cible", "objectif_general", "objectifs", "methodes", "programme"] as const;

export function convertirLigne(
  ligne: Record<string, string>,
  correspondances: Correspondances,
  ctx: ContexteConversion,
): Conversion {
  const valeurs: Partial<Record<Cible, string>> = {};
  const notes: string[] = [];
  for (const [colonne, cible] of Object.entries(correspondances)) {
    const v = (ligne[colonne] ?? "").trim();
    if (!cible || !v) continue;
    if (cible === "note_conception") notes.push(`${colonne} : ${v}`);
    else valeurs[cible] = valeurs[cible] ? `${valeurs[cible]}\n${v}` : v;
  }

  const titre = valeurs.titre?.replace(/\s+/g, " ").trim();
  if (!titre) return { statut: "ignoree", message: "Ligne sans titre (intertitre, total ou ligne vide)." };
  if (Object.values(valeurs).some((v) => /^(sous-?)?total\b/i.test(v.trim())) || /^\d+ formations?$/i.test(titre)) {
    return { statut: "ignoree", message: "Ligne de total." };
  }
  const remplies = Object.values(ligne).filter((v) => v.trim());
  const lettres = titre.replace(/[^\p{L}]/gu, "");
  if (remplies.length === 1 && lettres.length > 3 && lettres === lettres.toLocaleUpperCase("fr-FR")) {
    return { statut: "ignoree", message: "Intertitre (seule cellule remplie, en capitales)." };
  }

  const avertissements: string[] = [];
  let ref: string | null = null;
  let codeBase: string | null = null;
  if (valeurs.ref) {
    ref = normaliserRef(valeurs.ref);
    codeBase = ref ? null : codeBaseSansNumero(valeurs.ref);
    if (codeBase) avertissements.push(`Code « ${codeBase}X » sans numéro : le prochain code libre de ${codeBase} sera attribué.`);
    else if (!ref) avertissements.push(`Référence « ${valeurs.ref} » illisible : un code ESME sera attribué.`);
  }

  const code = thematique(valeurs, ref ?? codeBase, ctx);
  if (!code) return { statut: "erreur", message: "Thématique introuvable : choisissez une thématique par défaut." };
  if (ref && ref.split(" ")[0] !== code) {
    avertissements.push(`Le préfixe de « ${ref} » ne correspond pas à la thématique ${code} : un code ESME sera attribué.`);
    ref = null;
  }
  if (codeBase && codeBase.split(" ")[0] !== code) codeBase = null;

  let duree = valeurs.duree ? lireDuree(valeurs.duree) : null;
  if (duree === null && valeurs.duree_heures) duree = jourDepuisHeures(valeurs.duree_heures);
  if (duree === null) {
    avertissements.push("Durée absente ou illisible : 1 jour retenu, à vérifier.");
    duree = 1;
  }

  const catalogue = /niche/i.test(valeurs.catalogue ?? "") ? "niche" : /socle/i.test(valeurs.catalogue ?? "") ? "socle" : ctx.defauts.catalogue;
  const modalite = valeurs.modalite?.replace(/\s+/g, " ").trim() || ctx.defauts.modalite;

  const objectifs = elements(valeurs.objectifs ?? "").filter(
    (o) => !/^a l'issue de la formation|sera capable de\s*:?$/.test(normaliser(o)),
  );

  let fiche: Fiche;
  try {
    fiche = normaliserFiche({
      titre,
      thematique: code,
      duree_jours: duree,
      modalite: modalite.charAt(0).toLocaleUpperCase("fr-FR") + modalite.slice(1),
      catalogue,
      dispositifs: lireDispositifs(valeurs.dispositifs ?? ""),
      public_cible: valeurs.public_cible?.replace(/\s*\n\s*/g, ", ") ?? "",
      objectif_general: (valeurs.objectif_general ?? "").replace(/\s+/g, " ").replace(/\.$/, "").trim(),
      objectifs,
      prerequis: elements(valeurs.prerequis ?? ""),
      methodes: elements(valeurs.methodes ?? ""),
      programme: programme(valeurs.programme ?? ""),
      les_plus: elements(valeurs.les_plus ?? ""),
      ...(valeurs.proposition?.trim() && { proposition: valeurs.proposition.replace(/\s+/g, " ").trim() }),
      ...(valeurs.intervenants?.trim() && { intervenants: valeurs.intervenants.replace(/\s+/g, " ").trim() }),
      ...(valeurs.suite_parcours?.trim() && { suite_parcours: elements(valeurs.suite_parcours) }),
      plateau_technique: { necessaire: false, mention: "" },
      note_conception: notes.join("\n"),
    });
  } catch (e) {
    return { statut: "erreur", message: e instanceof Error ? e.message : String(e) };
  }

  const manquantes = SECTIONS_ATTENDUES.filter((s) => {
    const v = fiche[s];
    return Array.isArray(v) ? v.length === 0 : !v;
  });
  if (manquantes.length) {
    avertissements.push(`À compléter : ${manquantes.map((s) => LIBELLES_SECTIONS[s].toLowerCase()).join(", ")}.`);
  }
  return { statut: "pret", fiche, ref, ...(codeBase && { codeBase }), avertissements };
}
