"use server";
import { redirect } from "next/navigation";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur, supabaseService } from "@/lib/supabase/server";
import { NouveauMotDePasse } from "@/lib/mot-de-passe";

export type EtatMdp = { erreur?: string };

/** La personne connectée remplace son mot de passe (provisoire ou non). */
export async function changerMotDePasse(_: EtatMdp, form: FormData): Promise<EtatMdp> {
  const profil = await profilCourant();
  if (!profil) redirect("/connexion");
  const p = NouveauMotDePasse.safeParse({ mdp: form.get("mdp"), confirmation: form.get("confirmation") });
  if (!p.success) return { erreur: p.error.issues[0].message };

  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.updateUser({ password: p.data.mdp });
  if (error) {
    return { erreur: /different|same/i.test(error.message) ? "Choisissez un mot de passe différent du précédent." : "Changement impossible pour le moment. Réessayez." };
  }
  if (profil.mdpProvisoire) {
    // Le drapeau est dans app_metadata (modifiable seulement côté serveur) ; on rafraîchit la session pour le prendre en compte
    await supabaseService().auth.admin.updateUserById(profil.id, { app_metadata: { mdp_provisoire: false } });
    await supabase.auth.refreshSession();
  }
  await supabase.rpc("journaliser", { p_action: "changement_mot_de_passe", p_objet_type: "profils", p_objet_id: profil.id, p_details: {} });
  redirect("/?mdp=1");
}
