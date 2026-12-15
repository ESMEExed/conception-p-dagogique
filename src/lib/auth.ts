import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseServeur } from "@/lib/supabase/server";
import type { Role } from "@/lib/roles";
import { mdpProvisoire } from "@/lib/mot-de-passe";

export type Profil = { id: string; email: string; nom: string; role: Role; mdpProvisoire: boolean };

/** Profil de l'utilisateur connecté (une seule lecture par requête). */
export const profilCourant = cache(async (): Promise<Profil | null> => {
  const supabase = await supabaseServeur();
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return null;
  const { data } = await supabase.from("profils").select("id, email, nom, role, actif").eq("id", id).single();
  if (!data || !data.actif) return null;
  return { id: data.id, email: data.email, nom: data.nom, role: data.role as Role, mdpProvisoire: mdpProvisoire(claims?.claims?.app_metadata) };
});

/** À appeler en tête de page ou d'action serveur : redirige si non connecté ou rôle insuffisant. */
export async function exigerRole(...roles: Role[]): Promise<Profil> {
  const profil = await profilCourant();
  if (!profil) redirect("/connexion");
  if (roles.length && !roles.includes(profil.role)) redirect("/?refus=1");
  return profil;
}
