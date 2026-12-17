"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { supabaseServeur } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { connexionParLienActive } from "@/lib/mot-de-passe";

export type EtatConnexion = { statut: "initial" | "envoye" | "erreur"; message?: string; email?: string };

const schema = z.object({ email: z.string().trim().toLowerCase().email("Adresse e-mail invalide") });

/** Connexion par e-mail et mot de passe (comptes créés par l'admin, sans envoi d'e-mail). */
export async function connecterMotDePasse(_: EtatConnexion, form: FormData): Promise<EtatConnexion> {
  const email = String(form.get("email") ?? "");
  const parse = schema.safeParse({ email });
  const mdp = String(form.get("mdp") ?? "");
  if (!parse.success) return { statut: "erreur", message: parse.error.issues[0].message, email };
  if (!mdp) return { statut: "erreur", message: "Saisissez votre mot de passe.", email };

  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.signInWithPassword({ email: parse.data.email, password: mdp });
  if (error) {
    // Même message que l'adresse existe ou non : on ne révèle pas la liste des comptes
    const message = /rate|too many/i.test(error.message)
      ? "Trop de tentatives. Patientez quelques minutes avant de réessayer."
      : "Adresse ou mot de passe incorrect.";
    return { statut: "erreur", message, email: parse.data.email };
  }
  await supabase.rpc("journaliser", { p_action: "connexion", p_objet_type: "session", p_objet_id: null, p_details: { methode: "mot_de_passe" } });
  redirect(retourAutorise(form.get("suivant")));
}

/** Seul retour accepté après connexion : l'autorisation de Claude (pas de redirection ouverte). */
function retourAutorise(suivant: FormDataEntryValue | null): string {
  const s = typeof suivant === "string" ? suivant : "";
  return /^\/oauth\/autoriser\?[^\\]*$/.test(s) && !s.includes("//") ? s : "/";
}

export async function envoyerLienMagique(_: EtatConnexion, form: FormData): Promise<EtatConnexion> {
  if (!connexionParLienActive()) return { statut: "erreur", message: "La connexion par lien e-mail n’est pas activée." };
  const parse = schema.safeParse({ email: form.get("email") });
  if (!parse.success) return { statut: "erreur", message: parse.error.issues[0].message, email: String(form.get("email") ?? "") };

  const supabase = await supabaseServeur();
  // shouldCreateUser: false → seuls les comptes créés par un administrateur peuvent se connecter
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
  redirect("/connexion");
}
