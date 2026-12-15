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
