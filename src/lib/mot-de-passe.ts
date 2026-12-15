import { randomInt } from "node:crypto";
import { z } from "zod";

// Connexion par mot de passe : comptes créés par l'admin avec un mot de passe provisoire,
// remplacé par la personne à sa première connexion (aucun e-mail nécessaire).

export const LONGUEUR_MIN_MDP = 12;

/** Sans caractères ambigus (0/O, 1/l/I) : le mot de passe se dicte ou se recopie sans erreur. */
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** 16 caractères tirés au hasard (≈ 92 bits), en 4 groupes : « aB3d-Ef4g-… ». */
export function genererMotDePasse(): string {
  const groupes = Array.from({ length: 4 }, () =>
    Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""),
  );
  return groupes.join("-");
}

export const NouveauMotDePasse = z
  .object({
    mdp: z.string().min(LONGUEUR_MIN_MDP, `${LONGUEUR_MIN_MDP} caractères minimum.`).max(72, "72 caractères maximum."),
    confirmation: z.string(),
  })
  .refine((v) => v.mdp === v.confirmation, { message: "Les deux mots de passe ne sont pas identiques.", path: ["confirmation"] })
  .refine((v) => !/^(.)\1+$/.test(v.mdp), { message: "Mot de passe trop simple.", path: ["mdp"] });

/** Le lien de connexion par e-mail suppose un serveur d'envoi : activé en local, ou avec CONNEXION_PAR_LIEN=1. */
export function connexionParLienActive(env: Record<string, string | undefined> = process.env): boolean {
  if (env.CONNEXION_PAR_LIEN === "1") return true;
  if (env.CONNEXION_PAR_LIEN === "0") return false;
  return /localhost|127\.0\.0\.1/.test(env.NEXT_PUBLIC_SUPABASE_URL ?? "");
}

/** Mot de passe provisoire à remplacer : drapeau posé par l'admin dans app_metadata (non modifiable par l'utilisateur). */
export function mdpProvisoire(appMetadata: unknown): boolean {
  return Boolean(appMetadata && typeof appMetadata === "object" && (appMetadata as Record<string, unknown>).mdp_provisoire === true);
}
