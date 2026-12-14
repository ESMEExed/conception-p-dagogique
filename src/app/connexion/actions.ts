"use server";
import { z } from "zod";
import { supabaseServeur } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";

export type EtatConnexion = { statut: "initial" | "envoye" | "erreur"; message?: string; email?: string };

const schema = z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide") });

export async function envoyerLienMagique(_: EtatConnexion, form: FormData): Promise<EtatConnexion> {
  const parse = schema.safeParse({ email: form.get("email") });
  if (!parse.success) return { statut: "erreur", message: parse.error.issues[0].message, email: String(form.get("email") ?? "") };

  const supabase = await supabaseServeur();
  // shouldCreateUser: false → seuls les comptes invités par un administrateur peuvent se connecter
  const { error } = await supabase.auth.signInWithOtp({
    email: parse.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${SITE_URL}/auth/callback` },
  });
  // Même réponse que le compte existe ou non : on ne révèle pas la liste des utilisateurs
  if (error && !/signups not allowed|not found|otp_disabled/i.test(error.message)) {
    return { statut: "erreur", message: "Envoi impossible pour le moment. Réessayez dans une minute.", email: parse.data.email };
  }
  return { statut: "envoye" };
}

export async function deconnecter() {
  const supabase = await supabaseServeur();
  await supabase.auth.signOut();
  const { redirect } = await import("next/navigation");
  redirect("/connexion");
}
