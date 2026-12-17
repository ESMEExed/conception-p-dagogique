/**
 * Médias déposés pour les activités « média » (vidéo ou audio) : types acceptés, nom de
 * fichier sûr, fichiers utilisés par un cours. Fonctions pures, testées.
 *
 * Les fichiers sont dans l'espace de stockage privé « elearning-medias », sous
 * « <elearning_id>/<fichier> » ; dans le paquet SCORM, sous « medias/<fichier> ».
 */
import { nomSur } from "./scorm";
import type { CoursLecteur } from "./lecteur";

export const BUCKET_MEDIAS = "elearning-medias";
/** 50 Mo, la limite de l'offre gratuite de Supabase par fichier. */
export const TAILLE_MAX_MEDIA = 50 * 1024 * 1024;
/** Au-delà, le paquet passe par le stockage (lien de téléchargement) au lieu d'une réponse directe. */
export const TAILLE_MAX_REPONSE = 4 * 1024 * 1024;

export const TYPES_MEDIA: Record<string, { ext: string; nature: "video" | "audio" }> = {
  "video/mp4": { ext: "mp4", nature: "video" },
  "video/webm": { ext: "webm", nature: "video" },
  "audio/mpeg": { ext: "mp3", nature: "audio" },
  "audio/mp4": { ext: "m4a", nature: "audio" },
  "audio/ogg": { ext: "ogg", nature: "audio" },
  "audio/wav": { ext: "wav", nature: "audio" },
};

/** Nom du fichier enregistré : identifiant de l'écran et nom d'origine, sans accent ni espace. */
export function nomMedia(ident: string, nomOrigine: string, type: string): string {
  const t = TYPES_MEDIA[type];
  if (!t) throw new Error("Type de média non accepté.");
  const base = nomOrigine.replace(/\.[A-Za-z0-9]{1,5}$/, "");
  return `${nomSur(ident, "ecran")}-${nomSur(base, "media").slice(0, 40).replace(/-+$/, "")}.${t.ext}`;
}

/** Un nom de fichier média valide (rien d'autre ne passe dans un chemin de stockage ou de paquet). */
export const fichierMediaValide = (f: string) => /^[a-z0-9][a-z0-9-]{0,100}\.(mp4|webm|mp3|m4a|ogg|wav)$/.test(f);

/** Fichiers médias utilisés par les écrans du cours (sans doublon). */
export function fichiersMedias(c: Pick<CoursLecteur, "modules">): string[] {
  const l = c.modules.flatMap((m) => m.ecrans).map((e) => (e.activite?.genre === "media" ? e.activite.fichier : "")).filter((f) => f && fichierMediaValide(f));
  return [...new Set(l)];
}

/** Politique de sécurité des pages du lecteur : ses propres fichiers, et les médias du stockage. */
export function cspLecteur(origineMedias: string | null): string {
  const medias = ["'self'", "blob:", ...(origineMedias ? [origineMedias] : [])].join(" ");
  return `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src ${medias}; connect-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'none'`;
}
