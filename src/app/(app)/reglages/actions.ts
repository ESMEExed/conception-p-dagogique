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
  for (const [code, valeur] of Object.entries(poids)) {
    const { error } = await supabase.from("score_criteres").update({ poids: valeur }).eq("code", code);
    if (error) return { erreur: error.message };
  }
  revalidatePath("/reglages");
  return { ok: "Pondération enregistrée. Elle s’applique aux prochaines notations." };
}
