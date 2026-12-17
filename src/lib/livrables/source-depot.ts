import type { SupabaseClient } from "@supabase/supabase-js";
import * as z from "zod/v4";
import { ErreurSource, lireSupport, MODES_SOURCE, type ModeSource, type SourceSupport } from "./source";

const uuid = z.uuid();

/** Lit le support déposé par le formateur, base de la génération. */
export async function supportDuFormateur(supabase: SupabaseClient, id: string, base: { fichierId: string; mode: ModeSource }): Promise<SourceSupport | { erreur: string }> {
  if (!uuid.safeParse(base.fichierId).success || !MODES_SOURCE.includes(base.mode)) return { erreur: "Support du formateur introuvable." };
  const { data: f } = await supabase.from("programme_fichiers").select("id, nom, chemin").eq("id", base.fichierId).eq("programme_id", id).maybeSingle();
  if (!f) return { erreur: "Support du formateur introuvable." };
  const { data: blob, error } = await supabase.storage.from("livrables").download(f.chemin);
  if (error || !blob) return { erreur: "Le support du formateur n’a pas pu être lu dans le stockage." };
  try {
    const { diapos } = await lireSupport(f.nom, new Uint8Array(await blob.arrayBuffer()));
    return { fichier_id: f.id, nom: f.nom, mode: base.mode, diapos };
  } catch (e) {
    return { erreur: e instanceof ErreurSource ? e.message : "Lecture du support impossible." };
  }
}

