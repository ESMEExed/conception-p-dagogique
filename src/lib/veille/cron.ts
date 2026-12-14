import { timingSafeEqual } from "node:crypto";

/** Vérifie l'en-tête « Authorization: Bearer <CRON_SECRET> » (envoyé par Vercel Cron), en temps constant. */
export function autoriseCron(enTete: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !enTete) return false;
  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(enTete);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}
