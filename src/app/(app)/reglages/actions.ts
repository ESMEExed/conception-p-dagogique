"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { validerPoids } from "@/lib/scoring";

export type Etat = { ok?: string; erreur?: string };

export async function enregistrerPoids(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin");
  const poids = Object.fromEntries(
    [...form.entries()].filter(([k]) => k.startsWith("poids_")).map(([k, v]) => [k.slice(6), Number(v)]),
  );
  const erreur = validerPoids(poids);
  if (erreur) return { erreur };
  const supabase = await supabaseServeur();
  // Critères mis à jour et notes existantes ré-échelonnées en une transaction
  const { error } = await supabase.rpc("appliquer_poids", { p_poids: poids });
  if (error) return { erreur: error.message };
  revalidatePath("/reglages");
  revalidatePath("/idees");
  return { ok: "Pondération enregistrée. Les notes des idées existantes ont été recalculées sur les nouveaux poids." };
}
