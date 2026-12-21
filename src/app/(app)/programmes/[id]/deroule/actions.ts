"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { peutEditer } from "@/lib/edition";
import { estEquipe } from "@/lib/roles";
import { modeles } from "@/lib/programmes";
import { appliquerOperation, chargerDeroule, type OperationDeroule } from "@/lib/deroule/deroule";
import { ACTIONS_SEQUENCE, reformulerSequence, type ActionSequence } from "@/lib/ia/reformuler-sequence";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { detaillerDeroule as detaillerParIA } from "@/lib/ia/detailler-deroule";
import type { LigneDeroule } from "@/lib/pipeline/schemas";

export type ResultatDeroule = { ok?: string; erreur?: string };

async function droits(id: string) {
  const profil = await exigerRole("admin", "concepteur", "formateur");
  const supabase = await supabaseServeur();
  const autorise = estEquipe(profil.role) || (await peutEditer(supabase, id));
  return { profil, supabase, autorise };
}

/** Applique une modification du déroulé et l'enregistre comme déroulé de référence. */
export async function modifierDeroule(id: string, o: OperationDeroule): Promise<ResultatDeroule> {
  const { profil, supabase, autorise } = await droits(id);
  if (!autorise) return { erreur: "Vous ne pouvez pas modifier ce déroulé dans l’état actuel du programme." };
  const d = await chargerDeroule(supabase, id);
  if (!d) return { erreur: "Programme introuvable." };
  let nouveau;
  try {
    nouveau = appliquerOperation(d.deroule, o);
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Modification invalide." };
  }
  const { error } = await supabase
    .from("programme_deroules")
    .upsert({ programme_id: id, deroule: nouveau, maj_par: profil.id }, { onConflict: "programme_id" });
  if (error) return { erreur: `Enregistrement impossible : ${error.message}` };
  revalidatePath(`/programmes/${id}/deroule`);
  return { ok: o.op === "supprimer" ? "Séquence supprimée." : o.op === "ajouter" ? "Séquence ajoutée." : "Déroulé enregistré." };
}

/** Propose une nouvelle version d'une séquence, rédigée par l'IA ; rien n'est enregistré. */
export async function proposerSequence(id: string, bloc: number, ligne: number, action: ActionSequence, consigne: string): Promise<{ erreur?: string; proposition?: LigneDeroule; explication?: string }> {
  const { supabase, autorise } = await droits(id);
  if (!autorise) return { erreur: "Vous ne pouvez pas modifier ce déroulé dans l’état actuel du programme." };
  if (!(action in ACTIONS_SEQUENCE)) return { erreur: "Demande invalide." };
  const precision = consigne.trim().slice(0, 1000);
  if (action === "libre" && precision.length < 5) return { erreur: "Précisez ce que l’IA doit faire." };
  const d = await chargerDeroule(supabase, id);
  if (!d?.deroule.blocs[bloc]?.lignes[ligne]) return { erreur: "Séquence introuvable." };
  try {
    const m = await modeles(supabase);
    const r = await reformulerSequence(d.fiche, d.deroule, bloc, ligne, action, precision, m.courant);
    await supabase.rpc("journaliser", { p_action: "proposition_ia_deroule", p_objet_type: "programme", p_objet_id: id, p_details: { bloc, ligne, action, modele: r.modele } });
    return { proposition: r.ligne, explication: r.explication };
  } catch (e) {
    console.error("Reformulation d’une séquence :", e);
    return { erreur: messageErreurIA(e) };
  }
}

/**
 * Détaille tout le déroulé avec l'IA (contenus, méthodes, sous-objectifs, évaluation), sans
 * toucher aux horaires ni aux durées. Le résultat devient le déroulé de référence ; « Annuler
 * toutes les modifications » ramène au déroulé d'avant (pipeline ou de départ).
 */
export async function detaillerDeroule(id: string): Promise<ResultatDeroule> {
  const { profil, supabase, autorise } = await droits(id);
  if (!autorise) return { erreur: "Vous ne pouvez pas modifier ce déroulé dans l’état actuel du programme." };
  if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
  const d = await chargerDeroule(supabase, id);
  if (!d) return { erreur: "Programme introuvable." };
  try {
    const m = await modeles(supabase);
    const r = await detaillerParIA(d.fiche, d.deroule, m.courant);
    if (!r.detaillees) return { erreur: "L’IA n’a rien détaillé : réessayez." };
    const { error } = await supabase
      .from("programme_deroules")
      .upsert({ programme_id: id, deroule: r.deroule, maj_par: profil.id }, { onConflict: "programme_id" });
    if (error) return { erreur: `Enregistrement impossible : ${error.message}` };
    await supabase.rpc("journaliser", { p_action: "deroule_detaille_ia", p_objet_type: "programme", p_objet_id: id, p_details: { origine: d.origine, sequences: r.detaillees, modele: r.modele } });
    revalidatePath(`/programmes/${id}/deroule`);
    return { ok: `Déroulé détaillé : ${r.detaillees} séquence(s) précisée(s). Relisez-les ; « Annuler toutes les modifications » ramène à la version d’avant.` };
  } catch (e) {
    console.error("Détail du déroulé :", e);
    return { erreur: messageErreurIA(e) };
  }
}

/** Abandonne les modifications : le déroulé redevient celui du pipeline ou celui de départ. */
export async function revenirDerouleAutomatique(id: string): Promise<ResultatDeroule> {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { error } = await supabase.from("programme_deroules").delete().eq("programme_id", id);
  if (error) return { erreur: error.message };
  revalidatePath(`/programmes/${id}/deroule`);
  return { ok: "Modifications abandonnées." };
}
