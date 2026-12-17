import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/env";
import type { CoursLecteur } from "./lecteur";
import { BUCKET_MEDIAS, fichiersMedias } from "./medias";

/** Origine du stockage Supabase (les médias y sont lus par le navigateur, par lien signé). */
export function origineMedias(): string | null {
  try {
    return new URL(SUPABASE_URL).origin;
  } catch {
    return null;
  }
}

/** Liens signés (1 heure) des médias du cours, pour l'aperçu ; droits du client fourni. */
export async function urlsMedias(supabase: SupabaseClient, id: string, cours: CoursLecteur): Promise<Record<string, string>> {
  const fichiers = fichiersMedias(cours);
  if (!fichiers.length) return {};
  const { data } = await supabase.storage.from(BUCKET_MEDIAS).createSignedUrls(fichiers.map((f) => `${id}/${f}`), 3600);
  const urls: Record<string, string> = {};
  for (const d of data ?? []) if (d.signedUrl && d.path) urls[d.path.slice(id.length + 1)] = d.signedUrl;
  return urls;
}

/** Contenu des médias du cours, pour le paquet. Un fichier introuvable est signalé, jamais inventé. */
export async function contenuMedias(supabase: SupabaseClient, id: string, cours: CoursLecteur): Promise<{ fichiers: Record<string, Uint8Array>; manquants: string[] }> {
  const fichiers: Record<string, Uint8Array> = {};
  const manquants: string[] = [];
  for (const f of fichiersMedias(cours)) {
    const { data } = await supabase.storage.from(BUCKET_MEDIAS).download(`${id}/${f}`);
    if (data) fichiers[f] = new Uint8Array(await data.arrayBuffer());
    else manquants.push(f);
  }
  return { fichiers, manquants };
}
