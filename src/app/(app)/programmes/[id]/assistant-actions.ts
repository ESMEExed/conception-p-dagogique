"use server";
import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { empreinteJeton, nouveauJeton } from "@/lib/elearning/apercu";
import { chargerCoursAssistant } from "@/lib/assistant-apprenant/corpus";
import { DUREES_LIEN_JOURS, QUOTA_DEFAUT } from "@/lib/assistant-apprenant/regles";

const uuid = z.uuid();
export type EtatAssistant = { ok?: string; erreur?: string; lien?: string };

/**
 * Crée un lien d'assistant pour les apprenants : le cours actuel de la formation est figé dans
 * le lien (sa « mémoire »). Le jeton n'est montré qu'une fois ; seule son empreinte est gardée.
 */
export async function creerLienAssistant(id: string, jours: number): Promise<EtatAssistant> {
  await exigerRole("admin", "concepteur");
  if (!uuid.safeParse(id).success) return { erreur: "Formation introuvable." };
  const supabase = await supabaseServeur();
  const cours = await chargerCoursAssistant(supabase, id);
  if ("erreur" in cours) return { erreur: cours.erreur };
  const d = (DUREES_LIEN_JOURS as readonly number[]).includes(jours) ? jours : 90;
  const jeton = nouveauJeton();
  const { error } = await supabase.from("assistants_apprenants").insert({
    programme_id: id,
    jeton_hash: empreinteJeton(jeton),
    titre: cours.titre.slice(0, 300),
    corpus: cours.corpus,
    source: cours.source.slice(0, 500),
    expire_le: new Date(Date.now() + d * 86400_000).toISOString(),
    quota_jour: QUOTA_DEFAUT,
  });
  if (error) return { erreur: `Lien refusé : ${error.message}` };
  revalidatePath(`/programmes/${id}/support`);
  const tronque = cours.tronque ? " Le cours est très long : seule sa première partie est donnée à l’assistant." : "";
  return { ok: `Lien créé, valable ${d} jours, à partir de : ${cours.source}. Copiez-le maintenant : il ne sera plus affiché.${tronque}`, lien: `/assistant-cours/${jeton}` };
}

export async function revoquerLienAssistant(id: string, lienId: string): Promise<EtatAssistant> {
  await exigerRole("admin", "concepteur");
  if (!uuid.safeParse(id).success || !uuid.safeParse(lienId).success) return { erreur: "Lien introuvable." };
  const supabase = await supabaseServeur();
  const { error } = await supabase.from("assistants_apprenants").update({ revoque: true }).eq("id", lienId).eq("programme_id", id);
  if (error) return { erreur: error.message };
  revalidatePath(`/programmes/${id}/support`);
  return { ok: "Lien révoqué : l’assistant ne répond plus à ce lien." };
}
