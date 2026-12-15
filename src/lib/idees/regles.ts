import { MOTIFS_PLATEAU, sansAccents, THEMATIQUE_PLATEAU_AUTORISE, THEMES_EXCLUS } from "@/lib/fiche/regles";
import { ENJEUX, type Dispositif } from "./referentiel";

/**
 * Règles métier de l'idéation, déterministes (elles ne dépendent pas de l'IA) :
 * thématiques exclues → idée rejetée avec un motif visible ; plateau technique → alerte,
 * sauf en fabrication additive ; catalogue socle/niche obligatoire ; « argent public » proscrit.
 */

export type Argument = { texte: string; note_ids: string[] };

export type IdeeSaisie = {
  titre: string;
  description: string;
  /** Ce que la formation doit permettre : résultat attendu pour l'entreprise et le participant. */
  objectif?: string;
  enjeu: string;
  secteur: string;
  thematique: string | null;
  catalogue: "socle" | "niche" | null;
  public_cible: string;
  dispositifs: Dispositif[];
  duree_indicative: string;
  arguments: Argument[];
  risques: string[];
  /** Plateau technique signalé par la saisie ou par le modèle. */
  plateau?: boolean;
};

export type Verdict = {
  /** Motif de rejet (thématique exclue), ou null. */
  exclusion: string | null;
  alerte_plateau: boolean;
  /** Erreurs de saisie qui empêchent l'enregistrement. */
  erreurs: string[];
};

const texteIdee = (i: IdeeSaisie) =>
  [i.titre, i.description, i.objectif ?? "", i.public_cible, i.duree_indicative, ...i.arguments.map((a) => a.texte), ...i.risques].join("\n");

export function verifierIdee(i: IdeeSaisie): Verdict {
  const erreurs: string[] = [];
  if (i.titre.trim().length < 5) erreurs.push("Donnez un titre à l’idée (5 caractères minimum).");
  if (!i.catalogue) erreurs.push("Choisissez le catalogue : socle ou niche.");
  if (!(ENJEUX as readonly string[]).includes(i.enjeu)) erreurs.push("Choisissez l’un des six enjeux de la signature pédagogique.");
  if (sansAccents(texteIdee(i)).includes("argent public")) erreurs.push("L’expression « argent public » est proscrite : reformulez.");

  // L'exclusion porte sur le sujet de la formation (titre, description), pas sur son public
  const sujet = sansAccents(`${i.titre}\n${i.description}`);
  const exclu = THEMES_EXCLUS.find((t) => t.motif.test(sujet));

  const plateau = Boolean(i.plateau) || MOTIFS_PLATEAU.test(sansAccents(texteIdee(i)));
  return {
    exclusion: exclu ? `Thématique hors périmètre : ${exclu.libelle}.` : null,
    alerte_plateau: plateau && i.thematique !== THEMATIQUE_PLATEAU_AUTORISE,
    erreurs,
  };
}

/** Note du modèle (sur 10) convertie sur le poids du critère, au dixième. */
export const noteSurPoids = (sur10: number, poids: number) =>
  Math.round(Math.min(Math.max(sur10, 0), 10) * poids) / 10;

/** Ré-échelonnement d'une note quand le poids de son critère change (miroir de appliquer_poids en SQL). */
export const noteReponderee = (note: number, ancien: number, nouveau: number) =>
  ancien === 0 ? 0 : Math.round((note * nouveau) / ancien * 10) / 10;

/** Moyenne au dixième des valeurs renseignées, ou null s'il n'y en a aucune. */
export function moyenne(valeurs: (number | null | undefined)[]): number | null {
  const v = valeurs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10) / 10 : null;
}

/** Retire de l'idée toute phrase contenant « argent public » (sortie du modèle, par sécurité). */
export function sansArgentPublic<T extends { texte: string }>(elements: T[]): T[];
export function sansArgentPublic(elements: string[]): string[];
export function sansArgentPublic(elements: (string | { texte: string })[]) {
  return elements.filter((e) => !sansAccents(typeof e === "string" ? e : e.texte).includes("argent public"));
}
