import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** Jeton d'un lien d'aperçu protégé : aléatoire, montré une seule fois ; seule son empreinte est gardée. */
export const nouveauJeton = () => randomBytes(32).toString("base64url");
export const empreinteJeton = (jeton: string) => createHash("sha256").update(jeton).digest("hex");
/** Forme d'un jeton valable (évite toute requête pour une adresse fantaisiste). */
export const jetonBienForme = (j: string) => /^[A-Za-z0-9_-]{43}$/.test(j);
