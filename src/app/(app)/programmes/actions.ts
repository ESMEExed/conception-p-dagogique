"use server";
import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";

/**
 * Supprime une formation et tout ce qui en dépend. Une formation publiée ne peut être
 * supprimée que par un administrateur (règle aussi imposée par la base).
 */
export async function supprimerFormation(id: string): Promise<{ erreur?: string }> {
  const profil = await exigerRole("admin", "concepteur");
  if (!z.uuid().safeParse(id).success) return { erreur: "Formation introuvable." };
  const supabase = await supabaseServeur();
  const { data: f } = await supabase.from("programmes").select("ref, titre, statut").eq("id", id).maybeSingle();
  if (!f) return { erreur: "Formation introuvable." };
  if (f.statut === "publie" && profil.role !== "admin") return { erreur: "Seul un administrateur peut supprimer une formation publiée." };
  // Fichiers déposés ou générés (stockage)
  const { data: fichiers } = await supabase.storage.from("livrables").list(id);
  if (fichiers?.length) await supabase.storage.from("livrables").remove(fichiers.map((x) => `${id}/${x.name}`));
  const { error, count } = await supabase.from("programmes").delete({ count: "exact" }).eq("id", id);
  if (error) return { erreur: error.message };
  if (!count) return { erreur: "Suppression refusée." };
  await supabase.rpc("journaliser", { p_action: "suppression_programme", p_objet_type: "programme", p_objet_id: id, p_details: { ref: f.ref, titre: f.titre } });
  revalidatePath("/", "layout");
  return {};
}
