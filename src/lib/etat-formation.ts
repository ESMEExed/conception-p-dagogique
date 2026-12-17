/**
 * Filtre « état » de la liste des formations : en conception (brouillon, revue formateur,
 * validée pédagogie : tout ce qui n'est pas encore publié) ou publiée.
 */
export const ETATS_FORMATION = [
  ["", "Toutes"],
  ["conception", "En conception"],
  ["publiee", "Publiées"],
] as const;

export type EtatFormation = (typeof ETATS_FORMATION)[number][0];

export const estEtatFormation = (v: string): v is EtatFormation => ETATS_FORMATION.some(([e]) => e === v);

export function correspondEtat(statut: string, etat: EtatFormation): boolean {
  if (etat === "publiee") return statut === "publie";
  if (etat === "conception") return statut !== "publie";
  return true;
}
