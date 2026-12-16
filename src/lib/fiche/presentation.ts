import type { Fiche } from "@/lib/fiche/schema";
import { heuresDe, sansAccents } from "@/lib/fiche/regles";

/** Textes et formats communs à la fiche programme (écran, PDF et Word). */

/** Durée au format de la fiche : « ½ journée (3,5 heures) », « 2 jours (14 heures) ». */
export function dureeFiche(jours: number): string {
  const h = String(heuresDe(jours)).replace(".", ",");
  if (jours === 0.5) return `½ journée (${h} heures)`;
  const n = Number.isInteger(jours) ? String(jours) : String(jours).replace(".", ",");
  return `${n} jour${jours > 1 ? "s" : ""} (${h} heures)`;
}

/** Date au format jj/mm/aaaa, heure de Paris. */
export function dateFiche(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
}

/** Adresse e-mail extraite de la mention de contact (« … – executive-education@esme.fr »). */
export function courriel(contact: string): string {
  return contact.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "executive-education@esme.fr";
}

// ——— Modèle « Fiche Prog » IA 100X21 (référence de mise en page depuis décembre 2026) ———

/** Élément de liste à libellé en gras facultatif (« Libellé : texte »). */
export type ElementFiche = { label?: string; texte: string };

/** Durée au format du modèle : « 1 jour (7 h) », « ½ journée (3,5 h) », « 2 jours (14 h) ». */
export function dureeCourte(jours: number): string {
  const h = String(heuresDe(jours)).replace(".", ",");
  if (jours === 0.5) return `½ journée (${h} h)`;
  const n = Number.isInteger(jours) ? String(jours) : String(jours).replace(".", ",");
  return `${n} jour${jours > 1 ? "s" : ""} (${h} h)`;
}

/** « Mise à jour : décembre 2026 » (mois et année, heure de Paris). */
export function moisFiche(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

export const SOUS_TITRE_OBJECTIFS = "Les objectifs opérationnels visés :";

/** Modalités d'évaluation du modèle (dispositif ESME : Queoval, satisfaction, attestation). */
export const EVALUATION_MODELE: ElementFiche[] = [
  { label: "En amont", texte: "test de positionnement sur Queoval" },
  { texte: "Productions évaluées pendant les ateliers" },
  { texte: "Évaluation finale des acquis sur Queoval" },
  { texte: "Questionnaires de satisfaction à chaud et à froid" },
  { texte: "Bilan de fin de formation rempli par le formateur" },
  { label: "Validation", texte: "attestation de fin de formation" },
];

/** Les trois piliers de la signature pédagogique ESME, formulés comme dans le modèle. */
export const SIGNATURE_MODELE: ElementFiche[] = [
  { label: "Maîtrise", texte: "l'expérience de la formation des ingénieurs et la proximité avec les écosystèmes technologiques" },
  { label: "Terrain", texte: "une formation construite à partir de vos réalités métier" },
  { label: "Opérationnalité", texte: "des méthodes et des outils immédiatement mobilisables, pour un impact mesurable" },
];

export const INTERVENANTS_DEFAUT = "Formateurs experts du domaine, disposant d’une expérience opérationnelle avérée, ESME Executive Education.";

export const ACCES_MODELE = "Inscription au plus tard 2 semaines avant la date souhaitée, selon les disponibilités des formateurs ; dates fixées avec vous en intra.";

/** Lieu selon la modalité : à distance, ou à l'ESME (Ivry-sur-Seine) et sur site en intra. */
export function lieuFiche(modalite: string): string {
  const m = sansAccents(modalite);
  if (/distanciel/.test(m) && !/presentiel/.test(m)) return "À distance, en classe virtuelle.";
  return "ESME, 65 bd de Brandebourg, 94200 Ivry-sur-Seine, ou sur votre site en intra.";
}

/** « Libellé : texte » → libellé en gras ; un deux-points tardif reste dans le texte. */
export function elementFiche(t: string): ElementFiche {
  const i = t.search(/\s:\s/);
  if (i > 0 && i <= 60) return { label: t.slice(0, i).trim(), texte: t.slice(i).replace(/^\s*:\s*/, "").trim() };
  return { texte: t.trim() };
}

/** Proposition : la première phrase est l'accroche (gras italique dans le modèle). */
export function propositionFiche(f: Pick<Fiche, "proposition">): { accroche: string; suite: string } | null {
  const t = (f.proposition ?? "").trim().replace(/\s+/g, " ");
  if (!t) return null;
  const m = t.match(/^(.+?[.!?])\s+(.+)$/);
  return m ? { accroche: m[1], suite: m[2] } : { accroche: t, suite: "" };
}

// Formulations fixes reprises mot pour mot du modèle PowerPoint « Fiche Prog » (SOFT 300).

export const EVALUATION_FICHE = {
  intro: "L’évaluation des acquis se fait via :",
  elements: ["Quiz d’auto-positionnement initial", "Quiz final de validation."],
};

export const RESSOURCES_FICHE = {
  intro: "Les participants reçoivent :",
  elements: ["Supports de cours", "Études de cas en lien avec votre activité"],
};

export const PREREQUIS_AUCUN = "Aucun prérequis n’est exigé";

/** Méthodes du modèle, reprises quand la fiche n'en précise pas encore. */
export const METHODES_STANDARD = [
  "Apports ciblés",
  "Études de vos cas réels",
  "Mises en situation",
  "Ateliers collaboratifs",
  "Feedback et co-construction",
];

/**
 * Prérequis affichés : l'auto-positionnement relève des modalités d'évaluation (modèle),
 * et une liste vide ou « aucun » donne la formule du modèle.
 */
export function prerequisFiche(f: Pick<Fiche, "prerequis">): string[] {
  const liste = f.prerequis
    .map((p) => p.trim())
    .filter((p) => p && !sansAccents(p).startsWith("auto-positionnement"));
  if (!liste.length || liste.every((p) => /^aucun\b/.test(sansAccents(p)))) return [PREREQUIS_AUCUN];
  return liste;
}

export function methodesFiche(f: Pick<Fiche, "methodes">): string[] {
  const liste = f.methodes.map((m) => m.trim()).filter((m) => m.replace(/[\s:.;-]/g, ""));
  return liste.length ? liste : METHODES_STANDARD;
}

/** Titre de créneau horaire (« Jour 1 matin », « Après-midi »…) : le modèle titre par thème, pas par horaire. */
const CRENEAU = /^(jour\s*\d+)?\s*(matin|apres-midi|apres midi)?$|^1\/2 journee$|^½ journee$/;

function enPhrase(t: string): string {
  const x = t.trim().replace(/\s+/g, " ");
  return x.charAt(0).toUpperCase() + x.slice(1);
}

/**
 * Séquences du programme telles qu'affichées. Une séquence titrée par un créneau horaire
 * est remise au format du modèle : titre thématique, puis une puce par élément.
 */
export function programmeFiche(f: Pick<Fiche, "programme">): Fiche["programme"] {
  return f.programme.map((s) => {
    const titre = sansAccents(s.titre.trim());
    if (!titre || !CRENEAU.test(titre)) return s;
    const source = [s.intro, ...s.points.map((p) => (p.label ? `${p.label} : ${p.texte}` : p.texte))]
      .map((t) => t.trim())
      .filter(Boolean)
      .join(" ; ")
      .replace(/\.$/, "");
    if (!source) return s;
    // « Thème : a ; b ; c » ou « Thème – a, b » : le thème devient le titre.
    const tete = source.match(/^(.{3,90}?)\s+[:–]\s+(.+)$/);
    const [theme, reste] = tete ? [tete[1], tete[2]] : (() => {
      const [premier, ...suite] = source.split(/\s*;\s*/);
      return [premier, suite.join(" ; ")];
    })();
    let elements = reste.split(/\s*;\s*/).filter(Boolean);
    let titreTheme = theme;
    // Un titre trop long garde sa première proposition ; la suite passe en puces.
    const morceaux = horsParentheses(theme, ",");
    if (theme.length > 60 && morceaux.length > 1) {
      titreTheme = morceaux[0];
      elements = [...morceaux.slice(1), ...elements];
    }
    const points = elements.map((texte) => ({ label: "", texte: enPhrase(texte) }));
    return { titre: enPhrase(titreTheme), intro: "", points };
  });
}

/** Découpe sur un séparateur, sauf à l'intérieur des parenthèses. */
function horsParentheses(texte: string, sep: string): string[] {
  const parts: string[] = [];
  let niveau = 0;
  let courant = "";
  for (const c of texte) {
    if (c === "(") niveau++;
    if (c === ")") niveau = Math.max(0, niveau - 1);
    if (c === sep && niveau === 0) {
      parts.push(courant.trim());
      courant = "";
    } else courant += c;
  }
  parts.push(courant.trim());
  return parts.filter(Boolean);
}
