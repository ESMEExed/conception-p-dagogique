"use server";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";

export type ResultatFormation = { id: string; ref: string | null; titre: string; statut: string };

/** Recherche rapide (palette Ctrl K) : formations visibles par l'utilisateur, par référence ou titre. */
export async function chercherFormations(texte: string): Promise<ResultatFormation[]> {
  await exigerRole();
  const supabase = await supabaseServeur();
  const q = texte.trim().slice(0, 80).replace(/[%_,()\\]/g, " ").trim();
  let requete = supabase.from("programmes").select("id, ref, titre, statut").order("updated_at", { ascending: false }).limit(8);
  if (q) requete = requete.or(`ref.ilike.%${q}%,titre.ilike.%${q}%`);
  const { data } = await requete;
  return (data ?? []) as ResultatFormation[];
}
