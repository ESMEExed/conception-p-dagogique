"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { normaliserCodeBase } from "@/lib/fiche/codes-esme";

export type EtatCode = { ok?: string; erreur?: string };

const texte = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const rafraichir = (id: string) => {
  revalidatePath(`/programmes/${id}`);
  revalidatePath("/programmes");
  revalidatePath("/reglages/codes");
};

/** Attribue un code ESME (nouveau numéro de la base choisie) à une formation non publiée. */
export async function attribuerCode(_: EtatCode, form: FormData): Promise<EtatCode> {
  await exigerRole("admin", "concepteur");
  const id = texte(form, "programme_id");
  const base = normaliserCodeBase(texte(form, "code_base"));
  if (!base) return { erreur: "Code de base invalide : format attendu « IA 100 » (le numéro après le X est attribué par Forge)." };
  const supabase = await supabaseServeur();
  const { data: p } = await supabase.from("programmes").select("thematique").eq("id", id).maybeSingle();
  if (!p) return { erreur: "Formation introuvable." };
  // Le préfixe du code est la thématique de la formation (« CYB 100X1 » est une formation CYB)
  if (p.thematique && base.split(" ")[0] !== p.thematique) {
    return { erreur: `Le code de base doit commencer par la thématique de la formation (${p.thematique}). Choisissez une formation de référence de la même thématique.` };
  }
  const { data, error } = await supabase.rpc("attribuer_code_esme", { p_programme: id, p_code_base: base, p_a_valider: false });
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: `Code attribué : ${data}.` };
}

export async function validerCodeBase(_: EtatCode, form: FormData): Promise<EtatCode> {
  await exigerRole("admin", "concepteur");
  const id = texte(form, "programme_id");
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc("valider_code_base", { p_programme: id });
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: "Code de base validé." };
}

/** Client, code client et parcours (colonnes du Tableau de suivi), pour une formation non publiée. */
export async function enregistrerClient(_: EtatCode, form: FormData): Promise<EtatCode> {
  await exigerRole("admin", "concepteur");
  const id = texte(form, "programme_id");
  const client = texte(form, "client").slice(0, 120) || null;
  const codeClient = texte(form, "code_client").slice(0, 40) || null;
  const parcours = texte(form, "parcours_ordre").slice(0, 120) || null;
  const supabase = await supabaseServeur();
  const { data: p } = await supabase.from("programmes").select("ref, statut").eq("id", id).maybeSingle();
  if (!p) return { erreur: "Formation introuvable." };
  if (p.statut === "publie") return { erreur: "Formation publiée : elle n’est pas modifiée." };
  if (codeClient && codeClient.toUpperCase() === p.ref?.toUpperCase()) {
    return { erreur: "Le code client ne doit pas être le code ESME : laissez-le vide si le client n’a pas son propre code." };
  }
  const { error } = await supabase.from("programmes").update({ client, code_client: codeClient, parcours_ordre: parcours }).eq("id", id);
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: "Informations client enregistrées." };
}
