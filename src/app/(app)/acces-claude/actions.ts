"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { creerJeton, revoquerJeton } from "@/lib/mcp/jetons";

export type EtatJeton = { jeton?: string; libelle?: string; erreur?: string };

/** Crée un jeton personnel. Il n'est affiché qu'une fois : seul son hash est conservé. */
export async function nouveauJeton(_: EtatJeton, form: FormData): Promise<EtatJeton> {
  await exigerRole("admin", "concepteur", "lecteur");
  const libelle = String(form.get("libelle") ?? "").trim();
  if (libelle.length < 2) return { erreur: "Donnez un nom au jeton (ex. « Claude Code – poste bureau »)." };
  const duree = String(form.get("validite") ?? "90");
  const jours = duree === "aucune" ? null : Number(duree);
  if (jours !== null && ![30, 90, 365].includes(jours)) return { erreur: "Durée de validité inconnue." };
  try {
    const jeton = await creerJeton(await supabaseServeur(), libelle, jours);
    revalidatePath("/acces-claude");
    return { jeton, libelle };
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Création impossible." };
  }
}

export async function revoquer(id: string) {
  await exigerRole("admin", "concepteur", "lecteur");
  // RLS : son propre jeton, ou n'importe lequel pour l'admin
  await revoquerJeton(await supabaseServeur(), id);
  revalidatePath("/acces-claude");
}
