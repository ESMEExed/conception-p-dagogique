"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur, supabaseService } from "@/lib/supabase/server";
import { ROLES } from "@/lib/roles";
import { SITE_URL } from "@/lib/env";

export type Etat = { ok?: string; erreur?: string };

const invitation = z.object({
  email: z.string().trim().toLowerCase().email("Adresse e-mail invalide"),
  nom: z.string().trim().min(2, "Nom trop court").max(120),
  role: z.enum(ROLES),
});

export async function inviter(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin");
  const p = invitation.safeParse(Object.fromEntries(form));
  if (!p.success) return { erreur: p.error.issues[0].message };

  const service = supabaseService();
  const { data, error } = await service.auth.admin.inviteUserByEmail(p.data.email, {
    data: { nom: p.data.nom },
    redirectTo: `${SITE_URL}/auth/callback`,
  });
  if (error) return { erreur: /already/i.test(error.message) ? "Ce compte existe déjà." : error.message };
  // Le rôle est posé dans app_metadata (non modifiable par l'utilisateur) puis synchronisé dans profils
  await service.auth.admin.updateUserById(data.user.id, { app_metadata: { role: p.data.role } });
  await (await supabaseServeur()).rpc("journaliser", {
    p_action: "invitation", p_objet_type: "profils", p_objet_id: data.user.id, p_details: { role: p.data.role },
  });
  revalidatePath("/utilisateurs");
  return { ok: `Invitation envoyée à ${p.data.email}.` };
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
