"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod/v4";
import type { SupabaseClient } from "@supabase/supabase-js";
import { estEquipe } from "@/lib/roles";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { exigerElearning } from "@/lib/elearning/acces";
import {
  chargerElearning, creerElearningSimple, ecrireTransposition, tacheEnCours, ErreurElearning, type Generation,
} from "@/lib/elearning/donnees";
import { empreinteDeroule } from "@/lib/elearning/regles";
import { extensionSource } from "@/lib/livrables/source";
import { lignesSimples, lireReglagesModule, NOM_VALIDATION_SIMPLE, type SourceSimple } from "@/lib/elearning/simple";
import { storyboardEnArrierePlan } from "@/lib/elearning/storyboard-arriere-plan";
import { lancerProduction, reprendreStoryboard, type Etat } from "./actions";

const erreur = (e: unknown): Etat => ({ erreur: e instanceof ErreurElearning ? e.message : messageErreurIA(e) });
const uuid = z.uuid();

const CONSEIL_DEROULE = "Ce déroulé est encore le déroulé de départ, trop général pour en tirer un cours : ouvrez l’onglet Déroulé et cliquez sur « Détailler le déroulé avec l’IA », ou partez du support de cours.";

/** Démarre la rédaction en arrière-plan : plan des chapitres, écrans, puis activités. */
async function demarrer(supabase: SupabaseClient, id: string, par: string) {
  const debut = new Date().toISOString();
  const g: Generation = { tache: "storyboard", libelle: "Création du module", statut: "en_cours", par, debut, maj: debut, message: "Écriture du plan des chapitres…" };
  const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
  if (error) throw new ErreurElearning(error.message);
  await storyboardEnArrierePlan(id, debut);
}

/** Vérifie la source choisie et la renvoie sous sa forme enregistrée. */
async function sourceChoisie(supabase: SupabaseClient, programmeId: string, origine: string, fichierId: string): Promise<SourceSimple> {
  if (origine === "support") {
    if (!uuid.safeParse(fichierId).success) throw new ErreurElearning("Choisissez le support de cours à utiliser.");
    const { data: f } = await supabase.from("programme_fichiers").select("id, nom").eq("id", fichierId).eq("programme_id", programmeId).maybeSingle();
    if (!f) throw new ErreurElearning("Support de cours introuvable.");
    if (!extensionSource(f.nom)) throw new ErreurElearning("Ce fichier ne peut pas être lu : choisissez un PowerPoint (.pptx), un PDF, un Word (.docx) ou un texte (.txt, .md).");
    return { type: "support", fichier_id: f.id as string, nom: f.nom as string };
  }
  const d = await chargerDeroule(supabase, programmeId);
  if (!d) throw new ErreurElearning("Formation introuvable, ou sans fiche programme.");
  if (d.origine === "depart") throw new ErreurElearning(CONSEIL_DEROULE);
  return { type: "deroule" };
}

/** Mode simple : crée le module et lance aussitôt sa rédaction complète. */
export async function creerElearningSimpleAction(programmeId: string, origine: string, fichierId: string): Promise<Etat> {
  const { supabase, profil } = await exigerElearning();
  if (!estEquipe(profil.role)) return { erreur: "Seuls l’administration et les concepteurs créent un e-learning." };
  if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
  let id: string;
  try {
    const source = await sourceChoisie(supabase, programmeId, origine, fichierId);
    id = await creerElearningSimple(supabase, programmeId, source, { id: profil.id, nom: profil.nom });
    await demarrer(supabase, id, profil.id);
    await supabase.rpc("journaliser", { p_action: "elearning_simple_cree", p_objet_type: "programme", p_objet_id: programmeId, p_details: { elearning: id, source: source.type } });
  } catch (e) {
    return erreur(e);
  }
  revalidatePath("/elearning");
  revalidatePath(`/programmes/${programmeId}`, "layout");
  redirect(`/elearning/${id}`);
}

async function contexteSimple(id: string) {
  const { profil, supabase } = await exigerElearning();
  const c = await chargerElearning(supabase, id);
  if (!c) throw new ErreurElearning("Module e-learning introuvable.");
  const r = lireReglagesModule(c.e.reglages);
  if (r.mode !== "simple" || !r.source) throw new ErreurElearning("Ce module n’a pas été créé en mode simple.");
  const { data: editable } = await supabase.rpc("peut_editer_elearning", { p_elearning: id });
  if (editable !== true) throw new ErreurElearning("Vous ne pouvez pas modifier ce module.");
  if (tacheEnCours(c.e.generation, Date.now())) throw new ErreurElearning(`Une tâche est déjà en cours : ${c.e.generation!.libelle}.`);
  return { profil, supabase, ...c, source: r.source };
}

/**
 * Recrée tout le module à partir de sa source (support de cours, ou déroulé actuel de la
 * formation) : plan, écrans et activités sont réécrits, y compris ceux corrigés à la main.
 */
export async function recreerElearningSimple(id: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, profil, source } = await contexteSimple(id);
    const d = await chargerDeroule(supabase, e.programme_id);
    if (!d) return { erreur: "La formation d’origine est introuvable." };
    if (source.type === "deroule" && d.origine === "depart") return { erreur: CONSEIL_DEROULE };
    const le = new Date().toISOString();
    const { error } = await supabase.from("elearnings").update({
      source_deroule: d.deroule, source_origine: d.origine, source_empreinte: empreinteDeroule(d.deroule),
      storyboard: {}, etape: "storyboard", validations: { transposition: { par: profil.id, nom: NOM_VALIDATION_SIMPLE, le } },
    }).eq("id", id);
    if (error) return { erreur: error.message };
    await ecrireTransposition(supabase, id, lignesSimples(source, d.deroule));
    await demarrer(supabase, id, profil.id);
    revalidatePath(`/elearning/${id}`, "layout");
    return { ok: "Création relancée : plan, écrans puis activités. Vous serez prévenu(e) dans le centre de notifications." };
  } catch (e) {
    return erreur(e);
  }
}

/** Reprend une création interrompue là où elle s'est arrêtée (écrans, ou activités restantes). */
export async function reprendreElearningSimple(id: string): Promise<Etat> {
  try {
    const { e } = await contexteSimple(id);
    return e.validations.storyboard ? await lancerProduction(id) : await reprendreStoryboard(id);
  } catch (e) {
    return erreur(e);
  }
}
