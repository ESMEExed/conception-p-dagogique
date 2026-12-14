"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { enregistrerConsigne, reinitialiserConsigne } from "@/lib/pipeline/pipeline";
import type { UsageModele } from "@/lib/pipeline/etapes";

export type EtatConsigne = { ok?: string; erreur?: string };

export async function enregistrer(code: string, _: EtatConsigne, form: FormData): Promise<EtatConsigne> {
  await exigerRole("admin");
  const supabase = await supabaseServeur();
  try {
    await enregistrerConsigne(supabase, code, {
      texte: String(form.get("consigne") ?? ""),
      usage: String(form.get("usage")) as UsageModele,
      definitif: form.get("definitif") === "on",
    });
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Enregistrement impossible." };
  }
  revalidatePath("/reglages/pipeline");
  return { ok: "Consigne enregistrée. Les étapes déjà exécutées signalent que leur consigne a changé." };
}

export async function reinitialiser(code: string): Promise<EtatConsigne> {
  await exigerRole("admin");
  const supabase = await supabaseServeur();
  try {
    await reinitialiserConsigne(supabase, code);
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Opération impossible." };
  }
  revalidatePath("/reglages/pipeline");
  return { ok: "Consigne brouillon rétablie." };
}
