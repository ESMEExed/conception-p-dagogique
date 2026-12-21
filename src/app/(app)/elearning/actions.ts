"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { exigerElearning } from "@/lib/elearning/acces";
import {
  cadrageDe, chargerElearning, creerElearning, ecrireTransposition, tacheEnCours, versLigneBase,
  ErreurElearning, type Elearning, type Generation,
} from "@/lib/elearning/donnees";
import { autreProposition, rechercherBenchmark, recommanderFormat, transposer } from "@/lib/elearning/ia";
import {
  DECISIONS, FORMATS, LIBELLES_ACTIVITE, LIBELLES_DECISION, TYPES_ACTIVITE, VISIBILITES,
  empreinteDeroule, fusionnerTransposition, reprendreLignes, sequencesDuDeroule,
  type Decision, type FormatElearning, type LigneTransposition, type TypeActivite, type Visibilite,
} from "@/lib/elearning/regles";
import { urlValide } from "@/lib/veille/regles";
import { chargerEcrans, chargerEcransProduits, reglagesElearning } from "@/lib/elearning/donnees";
import { productionEnArrierePlan } from "@/lib/elearning/production-arriere-plan";
import { storyboardEnArrierePlan } from "@/lib/elearning/storyboard-arriere-plan";
import {
  EVALUATIONS, MOUVEMENTS, bloquants, controlesStoryboard, sequencesElearning,
  type ContenuEcran, type Evaluation, type Mouvement, type PointAVerifier,
} from "@/lib/elearning/storyboard";
import { NIVEAUX_BLOOM } from "@/lib/pipeline/schemas";
import { estSimple } from "@/lib/elearning/simple";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Etat = { ok?: string; erreur?: string };

const chemin = (id: string) => `/elearning/${id}`;

function rafraichir(id: string) {
  revalidatePath("/elearning");
  revalidatePath(chemin(id), "layout");
}

async function contexte(id: string) {
  const { profil, supabase } = await exigerElearning();
  const c = await chargerElearning(supabase, id);
  if (!c) throw new ErreurElearning("Module e-learning introuvable.");
  const { data: editable } = await supabase.rpc("peut_editer_elearning", { p_elearning: id });
  return { profil, supabase, ...c, editable: editable === true, equipe: estEquipe(profil.role) };
}

const erreur = (e: unknown): Etat => ({ erreur: e instanceof ErreurElearning ? e.message : messageErreurIA(e) });

/* ------------------------------------------------------------------ création */

export async function creerElearningAction(programmeId: string): Promise<Etat> {
  const { supabase, profil } = await exigerElearning();
  if (!estEquipe(profil.role)) return { erreur: "Seuls l’administration et les concepteurs créent un e-learning." };
  let id: string;
  try {
    id = await creerElearning(supabase, programmeId);
  } catch (e) {
    return erreur(e);
  }
  revalidatePath("/elearning");
  revalidatePath(`/programmes/${programmeId}`);
  redirect(chemin(id));
}

export async function supprimerElearning(id: string): Promise<Etat> {
  const { supabase, profil } = await exigerElearning();
  if (!estEquipe(profil.role)) return { erreur: "Seuls l’administration et les concepteurs suppriment un e-learning." };
  const { error } = await supabase.from("elearnings").delete().eq("id", id);
  if (error) return { erreur: error.message };
  revalidatePath("/elearning");
  redirect("/elearning");
}

/* ------------------------------------------------------------------ cadrage */

export async function enregistrerCadrage(id: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, editable } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    const format = String(form.get("format") ?? "");
    const duree = Number(form.get("duree_visee_min") ?? 0);
    const maj = {
      format: (FORMATS as readonly string[]).includes(format) ? (format as FormatElearning) : null,
      duree_visee_min: Number.isFinite(duree) && duree >= 5 ? Math.min(Math.round(duree), 6000) : null,
      public_cible: String(form.get("public_cible") ?? "").trim().slice(0, 2000),
      contexte_metier: String(form.get("contexte_metier") ?? "").trim().slice(0, 2000),
      equipement: String(form.get("equipement") ?? "").trim().slice(0, 1000),
    };
    const { error } = await supabase.from("elearnings").update(maj).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Cadrage enregistré." };
  } catch (e) {
    return erreur(e);
  }
}

export async function ajouterConcurrent(id: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, e, editable } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    const lien = urlValide(String(form.get("lien") ?? ""));
    const nom = String(form.get("nom") ?? "").trim();
    if (!nom || !lien) return { erreur: "Indiquez au moins le nom de la formation et un lien valide (https://…)." };
    const f = {
      nom, lien, organisme: String(form.get("organisme") ?? "").trim(), format: String(form.get("format") ?? "").trim(),
      a_retenir: String(form.get("a_retenir") ?? "").trim(), manuel: true,
    };
    const { error } = await supabase.from("elearnings").update({ benchmark: [...e.benchmark, f] }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Formation ajoutée au benchmark." };
  } catch (e) {
    return erreur(e);
  }
}

export async function retirerConcurrent(id: string, index: number): Promise<Etat> {
  try {
    const { supabase, e, editable } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    const { error } = await supabase.from("elearnings").update({ benchmark: e.benchmark.filter((_, i) => i !== index) }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return {};
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ tâches IA en arrière-plan */

type Travail = (args: { supabase: SupabaseClient; e: Elearning; lignes: LigneTransposition[] }) => Promise<Record<string, unknown>>;

/**
 * Lance une tâche IA sans bloquer l'écran : l'état « en cours » est enregistré, la réponse
 * part tout de suite, et le résultat (ou l'échec) est écrit ensuite. Le changement d'état
 * déclenche la notification « prête » ou « échec » pour la personne qui l'a lancée.
 */
async function lancer(id: string, tache: Generation["tache"], libelle: string, travail: Travail): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, lignes, editable, profil } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: `Une tâche est déjà en cours : ${e.generation!.libelle}.` };
    const debut = new Date().toISOString();
    const g: Generation = { tache, libelle, statut: "en_cours", par: profil.id, debut };
    const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
    if (error) return { erreur: error.message };
    after(async () => {
      try {
        const maj = await travail({ supabase, e, lignes });
        await supabase.from("elearnings").update({ ...maj, generation: { ...g, statut: "pret", fin: new Date().toISOString() } }).eq("id", id);
      } catch (err) {
        console.error(`E-learning (${tache}) :`, err);
        await supabase.from("elearnings")
          .update({ generation: { ...g, statut: "echec", message: erreur(err).erreur?.slice(0, 500), fin: new Date().toISOString() } })
          .eq("id", id);
      }
    });
    rafraichir(id);
    return { ok: `${libelle} lancée : vous serez prévenu(e) dans le centre de notifications.` };
  } catch (e) {
    return erreur(e);
  }
}

async function source(supabase: SupabaseClient, e: Elearning) {
  const d = await chargerDeroule(supabase, e.programme_id);
  if (!d) throw new ErreurElearning("La formation d’origine est introuvable.");
  // La fiche sert au contexte (public, prérequis) ; intitulé, objectifs et déroulé sont ceux copiés.
  return { titre: e.titre, objectifs: e.objectifs, fiche: d.fiche, deroule: e.source_deroule, cadrage: cadrageDe(e) };
}

export async function lancerRecommandation(id: string): Promise<Etat> {
  return lancer(id, "recommandation", "Recommandation de format", async ({ supabase, e }) => {
    const m = await modeles(supabase);
    const r = await recommanderFormat(await source(supabase, e), m.conception);
    return { recommandation: r };
  });
}

export async function lancerBenchmark(id: string): Promise<Etat> {
  return lancer(id, "benchmark", "Recherche de formations concurrentes", async ({ supabase, e }) => {
    const m = await modeles(supabase);
    const r = await rechercherBenchmark(e.titre, e.objectifs, e.public_cible, m.courant);
    // Les formations ajoutées à la main sont conservées.
    return { benchmark: [...e.benchmark.filter((f) => f.manuel), ...r.formations] };
  });
}

export async function lancerTransposition(id: string): Promise<Etat> {
  return lancer(id, "transposition", "Transposition", async ({ supabase, e, lignes }) => {
    if (e.validations.transposition) throw new ErreurElearning("La transposition est validée : rouvrez-la avant de la refaire.");
    const m = await modeles(supabase);
    const s = await source(supabase, e);
    const r = await transposer(s, m.conception);
    const fusion = fusionnerTransposition(sequencesDuDeroule(e.source_deroule), r.sortie.sequences, lignes);
    await ecrireTransposition(supabase, e.id, fusion);
    return { bilan: { objectifs: r.sortie.objectifs, synthese: r.sortie.synthese, modele: r.modele }, etape: "transposition" };
  });
}

/* ------------------------------------------------------------------ transposition : lignes */

export async function modifierLigne(id: string, ligneId: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, editable, e } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (e.validations.transposition) return { erreur: "La transposition est validée : rouvrez-la pour la modifier." };
    const decision = String(form.get("decision") ?? "");
    const type = String(form.get("type_activite") ?? "");
    const duree = Number(form.get("duree_elearning_min") ?? 0);
    if (!(DECISIONS as readonly string[]).includes(decision)) return { erreur: "Décision inconnue." };
    if (!(TYPES_ACTIVITE as readonly string[]).includes(type)) return { erreur: "Type d’activité inconnu." };
    const bloom = String(form.get("bloom") ?? "");
    const maj = {
      decision: decision as Decision,
      type_activite: type as TypeActivite,
      bloom: (NIVEAUX_BLOOM as readonly string[]).includes(bloom) ? bloom : "",
      activite: String(form.get("activite") ?? "").trim().slice(0, 2000),
      justification: String(form.get("justification") ?? "").trim().slice(0, 1000),
      alerte: String(form.get("alerte") ?? "").trim().slice(0, 1000),
      duree_elearning_min: decision === "elearning" && Number.isFinite(duree) ? Math.max(0, Math.min(240, Math.round(duree))) : 0,
      modifie_main: true,
    };
    const { error } = await supabase.from("elearning_transpositions").update(maj).eq("id", ligneId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Ligne enregistrée." };
  } catch (e) {
    return erreur(e);
  }
}

/** Autre proposition de l'IA pour une ligne (attendue à l'écran : une seule séquence). */
export async function proposerAutreLigne(id: string, ligneId: string, consigne: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, editable, e, lignes } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (e.validations.transposition) return { erreur: "La transposition est validée : rouvrez-la pour la modifier." };
    const l = lignes.find((x) => x.id === ligneId);
    if (!l) return { erreur: "Ligne introuvable." };
    const actuelle = `${LIBELLES_DECISION[l.decision]} — ${LIBELLES_ACTIVITE[l.type_activite as TypeActivite] ?? l.type_activite} : ${l.activite} (${l.justification})`;
    const m = await modeles(supabase);
    const r = await autreProposition(await source(supabase, e), m.conception, l.ordre, actuelle, consigne.trim().slice(0, 1000));
    const [nouvelle] = fusionnerTransposition(
      sequencesDuDeroule(e.source_deroule).filter((s) => s.ordre === l.ordre),
      [r.sortie],
    );
    const { error } = await supabase.from("elearning_transpositions").update({ ...versLigneBase(nouvelle), ordre: l.ordre }).eq("id", ligneId);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Nouvelle proposition enregistrée pour cette séquence." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ validations */

export async function validerTransposition(id: string): Promise<Etat> {
  try {
    const { supabase, e, lignes, profil, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs valident une étape." };
    if (!lignes.length) return { erreur: "Aucune transposition à valider." };
    if (lignes.length !== sequencesDuDeroule(e.source_deroule).length) return { erreur: "La transposition ne couvre pas toutes les séquences du déroulé : relancez-la." };
    const validations = { ...e.validations, transposition: { par: profil.id, nom: profil.nom, le: new Date().toISOString() } };
    const { error } = await supabase.from("elearnings").update({ validations, etape: "storyboard" }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Transposition validée. Prochaine étape : le storyboard." };
  } catch (e) {
    return erreur(e);
  }
}

export async function rouvrirTransposition(id: string): Promise<Etat> {
  try {
    const { supabase, e, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs rouvrent une étape." };
    // Rouvrir la transposition rouvre aussi les validations qui en dépendent.
    const { error } = await supabase.from("elearnings").update({ validations: {}, etape: "transposition" }).eq("id", e.id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Transposition rouverte." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ storyboard */

const texte = (form: FormData, cle: string, max: number) => String(form.get(cle) ?? "").trim().slice(0, max);

/** Lance (ou relance) la rédaction du storyboard en arrière-plan : scénario, puis écrans module par module. */
export async function lancerStoryboard(id: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, lignes, editable, profil } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (!e.validations.transposition) return { erreur: "Validez d’abord la transposition : elle sert de base au storyboard." };
    if (e.validations.storyboard) return { erreur: "Le storyboard est validé : rouvrez-le avant de le refaire." };
    if (!sequencesElearning(lignes).length) return { erreur: "Aucune séquence n’est décidée en e-learning : il n’y a pas d’écrans à concevoir." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: `Une tâche est déjà en cours : ${e.generation!.libelle}.` };
    const debut = new Date().toISOString();
    const g: Generation = { tache: "storyboard", libelle: "Rédaction du storyboard", statut: "en_cours", par: profil.id, debut, maj: debut, message: "Écriture du scénario…" };
    const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
    if (error) return { erreur: error.message };
    await storyboardEnArrierePlan(id, debut);
    rafraichir(id);
    return { ok: "Storyboard lancé : scénario, puis écrans module par module. Vous serez prévenu(e) dans le centre de notifications." };
  } catch (e) {
    return erreur(e);
  }
}

/**
 * Reprend une rédaction du storyboard interrompue (relais coupé, échec sur un module) là où elle
 * s'est arrêtée : le scénario et les modules déjà écrits sont gardés, seuls les suivants sont rédigés.
 */
export async function reprendreStoryboard(id: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, editable, profil } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (e.validations.storyboard) return { erreur: "Le storyboard est validé : rouvrez-le avant de le modifier." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: `Une tâche est déjà en cours : ${e.generation!.libelle}.` };
    const sb = e.storyboard;
    const total = sb?.modules?.length ?? 0;
    const ecrits = sb?.ecrits ?? 0;
    if (!sb?.lancement || !total || ecrits >= total) return { erreur: "Il n’y a pas de rédaction interrompue à reprendre." };
    // Même lancement que la rédaction d'origine : le relais repart du module suivant sans réécrire le scénario.
    const maj = new Date().toISOString();
    const g: Generation = {
      tache: "storyboard", libelle: "Rédaction du storyboard", statut: "en_cours", par: profil.id, debut: sb.lancement, maj,
      message: `Reprise : écrans du module ${ecrits + 1} sur ${total}…`,
    };
    const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
    if (error) return { erreur: error.message };
    await storyboardEnArrierePlan(id, sb.lancement);
    rafraichir(id);
    return { ok: `Rédaction reprise au module ${ecrits + 1} sur ${total}. Les modules déjà écrits sont gardés.` };
  } catch (e) {
    return erreur(e);
  }
}

/** Garde-fous communs aux corrections du storyboard. */
async function contexteStoryboard(id: string) {
  const c = await contexte(id);
  if (!c.editable) throw new ErreurElearning("Vous ne pouvez pas modifier ce module.");
  if (c.e.validations.storyboard) throw new ErreurElearning("Le storyboard est validé : rouvrez-le pour le modifier.");
  if (tacheEnCours(c.e.generation, Date.now())) throw new ErreurElearning("Le storyboard est en cours de rédaction : attendez la fin.");
  return c;
}

/** Corrige un écran à la main : il ne sera plus jamais remplacé sans avertissement. */
export async function modifierEcran(id: string, ecranId: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, lignes, e } = await contexteStoryboard(id);
    const { data: actuel } = await supabase.from("elearning_ecrans").select("contenu").eq("id", ecranId).eq("elearning_id", id).maybeSingle();
    if (!actuel) return { erreur: "Écran introuvable." };
    const type = String(form.get("type_activite") ?? "");
    const mouvement = String(form.get("mouvement") ?? "");
    const evaluation = String(form.get("evaluation") ?? "");
    const sequence = Number(form.get("sequence"));
    const objectif = Number(form.get("objectif"));
    if (!(TYPES_ACTIVITE as readonly string[]).includes(type)) return { erreur: "Type d’activité inconnu." };
    if (!(MOUVEMENTS as readonly string[]).includes(mouvement)) return { erreur: "Mouvement inconnu." };
    if (!(EVALUATIONS as readonly string[]).includes(evaluation)) return { erreur: "Évaluation inconnue." };
    if (!lignes.some((l) => l.ordre === sequence)) return { erreur: "Séquence inconnue." };
    if (!(objectif >= 1 && objectif <= e.objectifs.length)) return { erreur: "Objectif inconnu." };
    const media = Number(form.get("duree_media_min") ?? 0);
    const contenu: ContenuEcran = {
      ...(actuel.contenu as ContenuEcran),
      sequence, objectif,
      mouvement: mouvement as Mouvement,
      type_activite: type as TypeActivite,
      evaluation: evaluation as Evaluation,
      titre: texte(form, "titre", 300),
      intention: texte(form, "intention", 1000),
      contenu: texte(form, "contenu", 4000),
      reponses: texte(form, "reponses", 6000),
      medias: texte(form, "medias", 2000),
      duree_media_min: Number.isFinite(media) ? Math.max(0, Math.min(30, Math.round(media * 2) / 2)) : 0,
      branchements: texte(form, "branchements", 2000),
      sources: texte(form, "sources", 3000).split("\n").map((x) => x.trim()).filter(Boolean),
    };
    const { error } = await supabase.from("elearning_ecrans").update({ contenu, modifie_main: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Écran enregistré." };
  } catch (e) {
    return erreur(e);
  }
}

/** Corrige le scénario d'un module (titre, objectif opérationnel, rappel, production, durée visée). */
export async function modifierModule(id: string, n: number, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, e } = await contexteStoryboard(id);
    const modules = [...(e.storyboard.modules ?? [])];
    if (!modules[n - 1]) return { erreur: "Module introuvable." };
    const duree = Number(form.get("duree_visee_min"));
    modules[n - 1] = {
      ...modules[n - 1],
      titre: texte(form, "titre", 300),
      objectif_operationnel: texte(form, "objectif_operationnel", 1000),
      rappel_actif: texte(form, "rappel_actif", 1000),
      production: texte(form, "production", 1000),
      duree_visee_min: Number.isFinite(duree) ? Math.max(5, Math.min(30, Math.round(duree))) : modules[n - 1].duree_visee_min,
    };
    const { error } = await supabase.from("elearnings").update({ storyboard: { ...e.storyboard, modules } }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Module enregistré." };
  } catch (e) {
    return erreur(e);
  }
}

/** Lève un point « à vérifier » : seule une personne le fait, avec son nom et la date. */
export async function leverPoint(id: string, ecranId: string, index: number): Promise<Etat> {
  try {
    const { supabase, editable, profil } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    const { data } = await supabase.from("elearning_ecrans").select("a_verifier").eq("id", ecranId).eq("elearning_id", id).maybeSingle();
    const points = (data?.a_verifier ?? []) as PointAVerifier[];
    if (!points[index]) return { erreur: "Point introuvable." };
    points[index] = { ...points[index], leve_par: profil.nom, leve_le: new Date().toISOString() };
    const { error } = await supabase.from("elearning_ecrans").update({ a_verifier: points }).eq("id", ecranId);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Point vérifié." };
  } catch (e) {
    return erreur(e);
  }
}

/**
 * Lève d'un coup tous les points « à vérifier » encore ouverts du module, après relecture :
 * chaque point garde le nom de la personne et la date, comme un par un. Réservé à l'équipe.
 */
export async function leverTousLesPoints(id: string): Promise<Etat> {
  try {
    const { supabase, editable, equipe, profil } = await contexte(id);
    if (!editable || !equipe) return { erreur: "Seuls l’administration et les concepteurs lèvent les points à vérifier." };
    const { data, error } = await supabase.from("elearning_ecrans").select("id, a_verifier").eq("elearning_id", id);
    if (error) return { erreur: error.message };
    const le = new Date().toISOString();
    let n = 0;
    for (const x of data ?? []) {
      const points = (x.a_verifier ?? []) as PointAVerifier[];
      if (!points.some((p) => !p.leve_le)) continue;
      const leves = points.map((p) => (p.leve_le ? p : (n++, { ...p, leve_par: profil.nom, leve_le: le })));
      const maj = await supabase.from("elearning_ecrans").update({ a_verifier: leves }).eq("id", x.id);
      if (maj.error) return { erreur: maj.error.message };
    }
    rafraichir(id);
    return { ok: n ? `${n} point(s) marqué(s) comme vérifié(s).` : "Aucun point à lever." };
  } catch (e) {
    return erreur(e);
  }
}

export async function validerStoryboard(id: string): Promise<Etat> {
  try {
    const { supabase, e, lignes, profil, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs valident une étape." };
    if (!e.validations.transposition) return { erreur: "La transposition n’est plus validée : validez-la d’abord." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: "Le storyboard est en cours de rédaction : attendez la fin." };
    const modules = e.storyboard.modules ?? [];
    if (!modules.length || (e.storyboard.ecrits ?? 0) < modules.length) return { erreur: "Le storyboard n’est pas complet : relancez sa rédaction." };
    const reglages = await reglagesElearning(supabase);
    const controles = controlesStoryboard({
      objectifs: e.objectifs, bilan: e.bilan.objectifs, lignes, modules, ecrans: await chargerEcrans(supabase, id),
      motsParMinute: reglages.mots_par_minute, dureeVisee: e.duree_visee_min,
    });
    const b = bloquants(controles);
    if (b.length) return { erreur: `Validation impossible : ${b.length} point(s) bloquant(s). ${b[0].message}` };
    const validations = { ...e.validations, storyboard: { par: profil.id, nom: profil.nom, le: new Date().toISOString() } };
    const { error } = await supabase.from("elearnings").update({ validations, etape: "production" }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Storyboard validé. Prochaine étape : la production des écrans." };
  } catch (e) {
    return erreur(e);
  }
}

export async function rouvrirStoryboard(id: string): Promise<Etat> {
  try {
    const { supabase, e, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs rouvrent une étape." };
    const validations = { ...e.validations };
    delete validations.storyboard;
    delete validations.controle;
    const { error } = await supabase.from("elearnings").update({ validations, etape: "storyboard" }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Storyboard rouvert." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ réglages (admin) */

export async function changerVisibilite(visibilite: Visibilite): Promise<Etat> {
  await exigerRole("admin");
  if (!(VISIBILITES as readonly string[]).includes(visibilite)) return { erreur: "Valeur inconnue." };
  const supabase = await supabaseServeur();
  const { data } = await supabase.from("reglages").select("valeur").eq("cle", "elearning").maybeSingle();
  const { error } = await supabase.from("reglages").upsert({ cle: "elearning", valeur: { ...((data?.valeur as object) ?? {}), visibilite } });
  if (error) return { erreur: error.message };
  revalidatePath("/", "layout");
  return { ok: "Visibilité du module e-learning enregistrée." };
}

/**
 * Reprend le déroulé actuel de la formation (sur demande, jamais automatiquement). Les lignes
 * de transposition des séquences inchangées sont gardées ; celles des séquences modifiées,
 * ajoutées ou supprimées sont à retransposer. Les validations sont à refaire.
 */
export async function appliquerNouveauDeroule(id: string): Promise<Etat> {
  try {
    const { supabase, e, lignes, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs changent la source d’un e-learning." };
    if (estSimple(e)) return { erreur: "Ce module a été créé en mode simple : utilisez « Tout recréer » pour repartir du déroulé actuel." };
    const d = await chargerDeroule(supabase, e.programme_id);
    if (!d || d.origine === "depart") return { erreur: "La formation n’a plus de déroulé exploitable." };
    const gardees = reprendreLignes(sequencesDuDeroule(d.deroule), lignes);
    const { error } = await supabase.from("elearnings").update({
      source_deroule: d.deroule, source_origine: d.origine, source_empreinte: empreinteDeroule(d.deroule), validations: {}, etape: "transposition",
    }).eq("id", id);
    if (error) return { erreur: error.message };
    await ecrireTransposition(supabase, id, gardees);
    rafraichir(id);
    const manque = sequencesDuDeroule(d.deroule).length - gardees.length;
    return { ok: manque ? `Déroulé mis à jour. ${manque} séquence(s) à retransposer : relancez la transposition.` : "Déroulé mis à jour." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ production des activités */

/**
 * Lance la production des activités jouables (modèle de rédaction courant), module par module,
 * en arrière-plan. `module` : un seul module ; sinon les modules dont un écran n'a pas encore
 * d'activité (`tout` : tous les modules). Les activités corrigées à la main sont gardées.
 */
export async function lancerProduction(id: string, o: { module?: number; tout?: boolean } = {}): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, editable, profil } = await contexte(id);
    if (!editable) return { erreur: "Vous ne pouvez pas modifier ce module." };
    if (!e.validations.storyboard) return { erreur: "Validez d’abord le storyboard : il sert de base aux activités." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: `Une tâche est déjà en cours : ${e.generation!.libelle}.` };
    const ecrans = await chargerEcransProduits(supabase, id);
    const modules = [...new Set(ecrans.map((x) => x.module))].sort((a, b) => a - b);
    const file = o.module !== undefined
      ? modules.filter((m) => m === o.module)
      : o.tout ? modules : modules.filter((m) => ecrans.some((x) => x.module === m && !x.activite && !x.activite_modifiee));
    if (!file.length) return { erreur: o.module !== undefined ? "Ce module n’a pas d’écrans." : "Toutes les activités sont déjà produites." };
    const debut = new Date().toISOString();
    const g: Generation = {
      tache: "production", libelle: "Production des activités", statut: "en_cours", par: profil.id, debut, maj: debut,
      file, total: file.length, message: `Activités du module ${file[0]} en cours…`,
    };
    const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
    if (error) return { erreur: error.message };
    await productionEnArrierePlan(id, debut);
    rafraichir(id);
    return { ok: `Production lancée (${file.length} module(s)). Vous serez prévenu(e) dans le centre de notifications.` };
  } catch (e) {
    return erreur(e);
  }
}
