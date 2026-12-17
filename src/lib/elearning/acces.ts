import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { estEquipe, type Role } from "@/lib/roles";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerElearning, reglagesElearning } from "./donnees";
import { changementsDeroule, empreinteDeroule, moduleVisible } from "./regles";

/** Accès au module e-learning : connecté, rôle autorisé, et module visible pour ce rôle. */
export async function exigerElearning(...roles: Role[]) {
  const profil = await exigerRole(...roles);
  const supabase = await supabaseServeur();
  const reglages = await reglagesElearning(supabase);
  if (!moduleVisible(reglages, profil.role)) notFound();
  return { profil, supabase, reglages };
}

/**
 * Le module e-learning affiché (partagé par la mise en page et les pages d'une même requête) :
 * le module, ses droits, et les changements du déroulé de la formation depuis sa création.
 */
export const elearningCourant = cache(async (id: string) => {
  const { profil, supabase, reglages } = await exigerElearning();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = await chargerElearning(supabase, id);
  if (!c) notFound();
  const [{ data: editable }, courant] = await Promise.all([
    supabase.rpc("peut_editer_elearning", { p_elearning: id }),
    chargerDeroule(supabase, c.e.programme_id),
  ]);
  const changements = courant && courant.origine !== "depart" && empreinteDeroule(courant.deroule) !== c.e.source_empreinte
    ? changementsDeroule(c.e.source_deroule, courant.deroule)
    : [];
  return { profil, supabase, reglages, ...c, editable: editable === true, equipe: estEquipe(profil.role), changements, fiche: courant?.fiche ?? null };
});
