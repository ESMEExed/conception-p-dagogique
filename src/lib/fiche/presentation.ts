import { heuresDe } from "@/lib/fiche/regles";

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

export const EVALUATION_FICHE = {
  intro: "L’évaluation des acquis se fait via :",
  elements: ["Un auto-positionnement initial", "Une évaluation individuelle finale des acquis"],
};
