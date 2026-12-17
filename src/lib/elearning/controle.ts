import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerCoursLecteur, chargerEcransProduits, chargerElearning, reglagesElearning } from "./donnees";
import { controlesQualite } from "./qualite";

/**
 * Tout ce qu'il faut pour le contrôle qualité d'un module : le module, ses écrans produits, le
 * cours tel que le lecteur le reçoit, et les points de contrôle. null si le module est introuvable.
 */
export async function chargerControle(supabase: SupabaseClient, id: string) {
  const c = await chargerElearning(supabase, id);
  if (!c) return null;
  const [ecrans, reglages, cours] = await Promise.all([
    chargerEcransProduits(supabase, id), reglagesElearning(supabase), chargerCoursLecteur(supabase, id, { apercu: false }),
  ]);
  const { data: der } = await supabase.from("elearning_ecrans").select("updated_at").eq("elearning_id", id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const controles = controlesQualite({
    objectifs: c.e.objectifs, bilan: c.e.bilan.objectifs, lignes: c.lignes, modules: c.e.storyboard.modules ?? [], ecrans,
    motsParMinute: reglages.mots_par_minute, cours: cours!, filRouge: c.e.storyboard.fil_rouge,
    relecture: c.e.relecture, derniereModification: (der?.updated_at as string | undefined) ?? null,
  });
  return { ...c, ecrans, reglages, cours: cours!, controles };
}
