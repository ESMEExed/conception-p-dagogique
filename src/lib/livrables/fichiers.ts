import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Rubriques de la formation où l'équipe peut déposer ses propres fichiers. */
export const RUBRIQUES_FICHIERS = ["fiche", "deroule", "support", "exercices"] as const;
export type RubriqueFichier = (typeof RUBRIQUES_FICHIERS)[number];

/** 50 Mo, comme la limite du stockage. */
export const TAILLE_MAX = 50 * 1024 * 1024;
export const EXTENSIONS = ["pptx", "ppt", "pdf", "docx", "doc", "xlsx", "xls", "odp", "odt", "ods", "png", "jpg", "jpeg", "zip", "mp4", "txt", "md"] as const;

/** `final` : version finale de la rubrique, déposée telle quelle (déjà au format ESME et complète). */
export type FichierDepose = { id: string; rubrique: RubriqueFichier; nom: string; taille: number; created_at: string; final: boolean };

export function nomFichierValide(nom: string): boolean {
  const ext = nom.split(".").pop()?.toLowerCase() ?? "";
  return nom.length > 0 && nom.length <= 200 && !/[\\/\u0000-\u001f]/.test(nom) && (EXTENSIONS as readonly string[]).includes(ext);
}

/** Chemin de stockage : dossier de la formation, nom sans accents ni espaces, préfixe unique. */
export function cheminFichier(programmeId: string, nom: string): string {
  const propre = nom.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-+/g, "-").slice(-120);
  return `${programmeId}/${randomUUID().slice(0, 8)}-${propre}`;
}

export function tailleLisible(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

export async function fichiersDeposes(supabase: SupabaseClient, programmeId: string, rubrique: RubriqueFichier): Promise<FichierDepose[]> {
  const { data } = await supabase
    .from("programme_fichiers")
    .select("id, rubrique, nom, taille, created_at, final")
    .eq("programme_id", programmeId)
    .eq("rubrique", rubrique)
    .order("final", { ascending: false })
    .order("created_at", { ascending: false });
  return (data ?? []) as FichierDepose[];
}
