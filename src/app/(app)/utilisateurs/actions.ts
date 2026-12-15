"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur, supabaseService } from "@/lib/supabase/server";
import { ROLES } from "@/lib/roles";
import { genererMotDePasse } from "@/lib/mot-de-passe";

export type Etat = { ok?: string; erreur?: string; mdp?: string };

const invitation = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
  nom: z.string().trim().min(2, "Nom trop court").max(120),
  role: z.enum(ROLES),
});

/** Crée un compte avec un mot de passe provisoire, affiché une seule fois à l'admin (aucun e-mail envoyé). */
export async function creerCompte(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin");
  const p = invitation.safeParse(Object.fromEntries(form));
  if (!p.success) return { erreur: p.error.issues[0].message };

  const mdp = genererMotDePasse();
  const service = supabaseService();
  // Rôle et drapeau « mot de passe provisoire » dans app_metadata : non modifiables par l'utilisateur
  const { data, error } = await service.auth.admin.createUser({
    email: p.data.email,
    password: mdp,
    email_confirm: true,
    app_metadata: { role: p.data.role, mdp_provisoire: true },
    user_metadata: { nom: p.data.nom },
  });
  if (error) return { erreur: /already|exists|registered/i.test(error.message) ? "Un compte existe déjà avec cette adresse." : error.message };
  await (await supabaseServeur()).rpc("journaliser", {
    p_action: "creation_compte", p_objet_type: "profils", p_objet_id: data.user.id, p_details: { role: p.data.role },
  });
  revalidatePath("/utilisateurs");
  return { ok: `Compte créé pour ${p.data.email}.`, mdp };
}

/** Nouveau mot de passe provisoire (mot de passe oublié) : l'ancien cesse de fonctionner. */
export async function reinitialiserMotDePasse(_: Etat, form: FormData): Promise<Etat> {
  const admin = await exigerRole("admin");
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success || id.data === admin.id) return { erreur: "Compte invalide." };
  const mdp = genererMotDePasse();
  const { error } = await supabaseService().auth.admin.updateUserById(id.data, { password: mdp, app_metadata: { mdp_provisoire: true } });
  if (error) return { erreur: "Réinitialisation impossible. Réessayez." };
  await (await supabaseServeur()).rpc("journaliser", {
    p_action: "reinitialisation_mot_de_passe", p_objet_type: "profils", p_objet_id: id.data, p_details: {},
  });
  return { ok: "Nouveau mot de passe provisoire :", mdp };
}

const majRole = z.object({ id: z.string().uuid(), role: z.enum(ROLES) });

export async function changerRole(form: FormData) {
  const admin = await exigerRole("admin");
  const p = majRole.parse(Object.fromEntries(form));
  if (p.id === admin.id) return; // on ne se retire pas soi-même le rôle admin
  // app_metadata reste la source de vérité ; le trigger synchronise profils
  await supabaseService().auth.admin.updateUserById(p.id, { app_metadata: { role: p.role } });
  await (await supabaseServeur()).rpc("journaliser", {
    p_action: "changement_role", p_objet_type: "profils", p_objet_id: p.id, p_details: { role: p.role },
  });
  revalidatePath("/utilisateurs");
}

export async function basculerActif(form: FormData) {
  const admin = await exigerRole("admin");
  const id = z.string().uuid().parse(form.get("id"));
  if (id === admin.id) return;
  const supabase = await supabaseServeur(); // passe par la RLS : seul un admin peut le faire
  const { data } = await supabase.from("profils").select("actif").eq("id", id).single();
  await supabase.from("profils").update({ actif: !data?.actif }).eq("id", id);
  revalidatePath("/utilisateurs");
}
