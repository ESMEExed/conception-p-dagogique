"use server";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { creerCode, ErreurOAuth, verifierDemande, type DemandeAutorisation } from "@/lib/mcp/oauth";

const champs = (form: FormData): DemandeAutorisation => ({
  client_id: String(form.get("client_id") ?? ""),
  redirect_uri: String(form.get("redirect_uri") ?? ""),
  code_challenge: String(form.get("code_challenge") ?? ""),
  code_challenge_method: String(form.get("code_challenge_method") ?? ""),
  response_type: String(form.get("response_type") ?? ""),
  state: form.get("state") ? String(form.get("state")) : undefined,
  resource: form.get("resource") ? String(form.get("resource")) : undefined,
});

/** Réponse de l'utilisateur à l'écran de consentement : code d'autorisation, ou refus. */
export async function repondre(form: FormData) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const d = champs(form);
  const retour = new URL((await verifierDemande(d)).redirect_uri);
  if (d.state) retour.searchParams.set("state", d.state);
  const supabase = await supabaseServeur();
  if (form.get("decision") !== "autoriser") {
    retour.searchParams.set("error", "access_denied");
    await supabase.rpc("journaliser", { p_action: "oauth_refus", p_objet_type: "session", p_objet_id: null, p_details: { client: d.client_id } });
    redirect(retour.toString());
  }
  try {
    retour.searchParams.set("code", await creerCode(d, profil.id));
  } catch (e) {
    retour.searchParams.set("error", e instanceof ErreurOAuth ? e.code : "server_error");
  }
  await supabase.rpc("journaliser", { p_action: "oauth_autorisation", p_objet_type: "session", p_objet_id: null, p_details: { client: d.client_id } });
  redirect(retour.toString());
}
