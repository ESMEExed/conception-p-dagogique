"use server";
import { revalidatePath } from "next/cache";
import { exigerElearning } from "@/lib/elearning/acces";
import { chargerElearning, chargerEcransProduits, tacheEnCours, ErreurElearning, type EcranProduit } from "@/lib/elearning/donnees";
import { ActiviteIA, LIBELLES_GENRE, genresPour, type Genre } from "@/lib/elearning/activites";
import {
  DUREES_APERCU, activiteVide, apresSuppression, contenuNouvelEcran, convertirActivite, deplacer, inserer,
  instantaneDe, planRetour, type Instantane, type Place,
} from "@/lib/elearning/editeur";
import { EVALUATIONS, type Evaluation } from "@/lib/elearning/storyboard";
import { lireActivite } from "@/lib/elearning/lecteur";
import { sourceStoryboard } from "@/lib/elearning/redaction-storyboard";
import { reecrireActivite } from "@/lib/elearning/ia";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { estEquipe } from "@/lib/roles";
import { empreinteJeton, nouveauJeton } from "@/lib/elearning/apercu";
import type { Etat } from "./actions";

const rafraichir = (id: string) => revalidatePath(`/elearning/${id}`, "layout");
const erreur = (e: unknown): Etat => ({ erreur: e instanceof ErreurElearning ? e.message : messageErreurIA(e) });
const places = (l: EcranProduit[]): Place[] => l.map((e) => ({ id: e.id, module: e.module, ordre: e.ordre }));

/** Le module, modifiable par cette personne, en production (storyboard validé, aucune rédaction en cours). */
async function production(id: string) {
  const { profil, supabase } = await exigerElearning();
  const c = await chargerElearning(supabase, id);
  if (!c) throw new ErreurElearning("Module e-learning introuvable.");
  const { data: editable } = await supabase.rpc("peut_editer_elearning", { p_elearning: id });
  if (editable !== true) throw new ErreurElearning("Vous ne pouvez pas modifier ce module.");
  if (!c.e.validations.storyboard) throw new ErreurElearning("Validez d’abord le storyboard.");
  if (tacheEnCours(c.e.generation, Date.now())) throw new ErreurElearning("Une rédaction est en cours : attendez la fin.");
  return { profil, supabase, ...c, ecrans: await chargerEcransProduits(supabase, id) };
}

async function ecrirePlaces(supabase: Awaited<ReturnType<typeof production>>["supabase"], id: string, l: Place[]) {
  for (const p of l) {
    const { error } = await supabase.from("elearning_ecrans").update({ module: p.module, ordre: p.ordre }).eq("id", p.id).eq("elearning_id", id);
    if (error) throw new ErreurElearning(error.message);
  }
}

/** Version enregistrée automatiquement avant une opération qui remplace du contenu. */
async function sauvegarder(supabase: Awaited<ReturnType<typeof production>>["supabase"], id: string, motif: string) {
  const [{ data: e }, ecrans, { data: der }] = await Promise.all([
    supabase.from("elearnings").select("storyboard").eq("id", id).single(),
    chargerEcransProduits(supabase, id),
    supabase.from("elearning_versions").select("numero").eq("elearning_id", id).order("numero", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const numero = (der?.numero ?? 0) + 1;
  const { error } = await supabase.from("elearning_versions").insert({ elearning_id: id, numero, motif: motif.slice(0, 300), snapshot: instantaneDe(e?.storyboard ?? {}, ecrans) });
  if (error) throw new ErreurElearning(error.message);
  return numero;
}

/* ------------------------------------------------------------------ plan */

export async function ajouterEcran(id: string, module: number, apres: string | null): Promise<Etat & { ecran?: string }> {
  try {
    const { supabase, e, lignes, ecrans } = await production(id);
    const nb = e.storyboard.modules?.length ?? 0;
    if (!(module >= 1 && module <= nb)) return { erreur: "Module inconnu." };
    const ref = ecrans.find((x) => x.id === apres) ?? ecrans.filter((x) => x.module === module).at(-1);
    const sequence = ref?.contenu.sequence ?? lignes.find((l) => l.decision === "elearning")?.ordre ?? 1;
    const { ordre, decalages } = inserer(places(ecrans), module, apres);
    await ecrirePlaces(supabase, id, decalages);
    const { data, error } = await supabase.from("elearning_ecrans").insert({
      elearning_id: id, module, ordre, contenu: contenuNouvelEcran(sequence, ref?.contenu.objectif ?? 1),
      modifie_main: true, activite: activiteVide("qcm"), activite_modifiee: true,
    }).select("id").single();
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Écran ajouté.", ecran: data.id };
  } catch (e) {
    return erreur(e);
  }
}

export async function dupliquerEcran(id: string, ecranId: string): Promise<Etat & { ecran?: string }> {
  try {
    const { supabase, ecrans } = await production(id);
    const x = ecrans.find((y) => y.id === ecranId);
    if (!x) return { erreur: "Écran introuvable." };
    const { ordre, decalages } = inserer(places(ecrans), x.module, x.id);
    await ecrirePlaces(supabase, id, decalages);
    const { data, error } = await supabase.from("elearning_ecrans").insert({
      elearning_id: id, module: x.module, ordre, contenu: { ...x.contenu, titre: `${x.contenu.titre} (copie)`.slice(0, 300) },
      a_verifier: x.a_verifier, modifie_main: true, activite: x.activite, activite_modifiee: true,
    }).select("id").single();
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Écran dupliqué.", ecran: data.id };
  } catch (e) {
    return erreur(e);
  }
}

export async function deplacerEcran(id: string, ecranId: string, sens: -1 | 1): Promise<Etat> {
  try {
    const { supabase, e, ecrans } = await production(id);
    const changes = deplacer(places(ecrans), ecranId, sens === -1 ? -1 : 1, e.storyboard.modules?.length ?? 1);
    if (!changes.length) return { erreur: "Cet écran ne peut pas aller plus loin." };
    await ecrirePlaces(supabase, id, changes);
    rafraichir(id);
    return { ok: "Écran déplacé." };
  } catch (e) {
    return erreur(e);
  }
}

export async function supprimerEcran(id: string, ecranId: string): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    const x = ecrans.find((y) => y.id === ecranId);
    if (!x) return { erreur: "Écran introuvable." };
    if (ecrans.filter((y) => y.module === x.module).length <= 1) return { erreur: "Un module garde au moins un écran." };
    const n = await sauvegarder(supabase, id, `Avant la suppression de l’écran M${x.module}-E${x.ordre} « ${x.contenu.titre} »`);
    const { error } = await supabase.from("elearning_ecrans").delete().eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    await ecrirePlaces(supabase, id, apresSuppression(places(ecrans), ecranId));
    rafraichir(id);
    return { ok: `Écran supprimé (version ${n} enregistrée avant).` };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ réglages et activité */

export async function enregistrerReglages(id: string, ecranId: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    const x = ecrans.find((y) => y.id === ecranId);
    if (!x) return { erreur: "Écran introuvable." };
    const titre = String(form.get("titre") ?? "").trim().slice(0, 300);
    const evaluation = String(form.get("evaluation") ?? "");
    if (!titre) return { erreur: "Le titre est obligatoire." };
    if (!(EVALUATIONS as readonly string[]).includes(evaluation)) return { erreur: "Évaluation inconnue." };
    const contenu = { ...x.contenu, titre, evaluation: evaluation as Evaluation, contenu: String(form.get("contenu") ?? "").slice(0, 4000) };
    const { error } = await supabase.from("elearning_ecrans").update({ contenu, modifie_main: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Réglages enregistrés." };
  } catch (e) {
    return erreur(e);
  }
}

/** Enregistre l'activité corrigée à la main (validée par le schéma) : l'IA ne la remplacera plus. */
export async function enregistrerActivite(id: string, ecranId: string, json: string): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    if (!ecrans.some((y) => y.id === ecranId)) return { erreur: "Écran introuvable." };
    let brut: unknown;
    try { brut = JSON.parse(json); } catch { return { erreur: "Activité illisible." }; }
    const r = ActiviteIA.safeParse(brut);
    if (!r.success) return { erreur: "Activité incomplète : vérifiez les champs." };
    const { error } = await supabase.from("elearning_ecrans").update({ activite: r.data, activite_modifiee: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Activité enregistrée." };
  } catch (e) {
    return erreur(e);
  }
}

/** Change la forme de l'activité en gardant son contenu ; la forme d'avant reste dans les versions. */
export async function changerForme(id: string, ecranId: string, genre: Genre): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    const x = ecrans.find((y) => y.id === ecranId);
    if (!x) return { erreur: "Écran introuvable." };
    if (!(genre in LIBELLES_GENRE)) return { erreur: "Forme inconnue." };
    const actuelle = lireActivite(x.activite);
    const nouvelle = actuelle ? convertirActivite(actuelle, genre) : activiteVide(genre);
    if (actuelle) await sauvegarder(supabase, id, `Avant le passage de M${x.module}-E${x.ordre} en « ${LIBELLES_GENRE[genre]} »`);
    const { error } = await supabase.from("elearning_ecrans").update({ activite: nouvelle, activite_modifiee: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: `Forme changée : ${LIBELLES_GENRE[genre]}. Le contenu est repris ; complétez ce qui manque.` };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ réécriture par l'IA (avant / après) */

export async function proposerReecriture(id: string, ecranId: string, consigne: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, lignes, ecrans } = await production(id);
    const x = ecrans.find((y) => y.id === ecranId);
    if (!x) return { erreur: "Écran introuvable." };
    const actuelle = lireActivite(x.activite);
    if (!actuelle) return { erreur: "Cet écran n’a pas encore d’activité." };
    const m = await modeles(supabase);
    const r = await reecrireActivite(await sourceStoryboard(supabase, e, lignes), e.storyboard, {
      ordre: x.ordre, titre: x.contenu.titre, mouvement: x.contenu.mouvement, intention: x.contenu.intention,
      type_activite: x.contenu.type_activite, genres: genresPour(x.contenu.type_activite), contenu: x.contenu.contenu,
      reponses: x.contenu.reponses, evaluation: x.contenu.evaluation, branchements: x.contenu.branchements, medias: x.contenu.medias,
    }, actuelle, consigne.trim().slice(0, 1000), m.courant);
    const { error } = await supabase.from("elearning_propositions").insert({
      ecran_id: ecranId, action: "reecrire", consigne: consigne.trim().slice(0, 1000), avant: actuelle, apres: r.activite,
    });
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Proposition prête : comparez avant / après, puis acceptez ou refusez." };
  } catch (e) {
    return erreur(e);
  }
}

/** Accepter (l'activité est remplacée, la précédente reste dans les versions) ou refuser. */
export async function deciderProposition(id: string, propositionId: string, accepter: boolean): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    const { data: p } = await supabase.from("elearning_propositions").select("id, ecran_id, apres, statut").eq("id", propositionId).maybeSingle();
    const x = p && ecrans.find((y) => y.id === p.ecran_id);
    if (!p || !x) return { erreur: "Proposition introuvable." };
    if (p.statut !== "propose") return { erreur: "Cette proposition a déjà été traitée." };
    if (accepter) {
      const r = ActiviteIA.safeParse(p.apres);
      if (!r.success) return { erreur: "La proposition n’est plus valable." };
      await sauvegarder(supabase, id, `Avant la réécriture par l’IA de M${x.module}-E${x.ordre}`);
      const { error } = await supabase.from("elearning_ecrans").update({ activite: r.data, activite_modifiee: true }).eq("id", x.id);
      if (error) return { erreur: error.message };
    }
    const { error } = await supabase.from("elearning_propositions").update({ statut: accepter ? "accepte" : "refuse" }).eq("id", propositionId);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: accepter ? "Proposition acceptée." : "Proposition refusée." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ commentaires (toute personne qui lit le module) */

export async function commenter(id: string, ecranId: string, _: Etat, form: FormData): Promise<Etat> {
  const { profil, supabase } = await exigerElearning();
  const contenu = String(form.get("contenu") ?? "").trim().slice(0, 4000);
  if (!contenu) return { erreur: "Écrivez un commentaire." };
  const { data: ecran } = await supabase.from("elearning_ecrans").select("id").eq("id", ecranId).eq("elearning_id", id).maybeSingle();
  if (!ecran) return { erreur: "Écran introuvable." };
  const { error } = await supabase.from("elearning_commentaires").insert({ elearning_id: id, ecran_id: ecranId, contenu, auteur: profil.id });
  if (error) return { erreur: "Commentaire refusé." };
  rafraichir(id);
  return { ok: "Commentaire ajouté." };
}

export async function resoudreCommentaire(id: string, commentaireId: string, resolu: boolean): Promise<Etat> {
  const { supabase } = await exigerElearning();
  const { data, error } = await supabase.from("elearning_commentaires").update({ resolu }).eq("id", commentaireId).eq("elearning_id", id).select("id");
  if (error || !data?.length) return { erreur: "Vous ne pouvez pas modifier ce commentaire." };
  rafraichir(id);
  return { ok: resolu ? "Commentaire résolu." : "Commentaire rouvert." };
}

export async function supprimerCommentaire(id: string, commentaireId: string): Promise<Etat> {
  const { supabase } = await exigerElearning();
  const { data, error } = await supabase.from("elearning_commentaires").delete().eq("id", commentaireId).eq("elearning_id", id).select("id");
  if (error || !data?.length) return { erreur: "Vous ne pouvez pas supprimer ce commentaire." };
  rafraichir(id);
  return { ok: "Commentaire supprimé." };
}

/* ------------------------------------------------------------------ versions */

export async function enregistrerVersion(id: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase } = await production(id);
    const motif = String(form.get("motif") ?? "").trim() || "Version enregistrée à la main";
    const n = await sauvegarder(supabase, id, motif);
    rafraichir(id);
    return { ok: `Version ${n} enregistrée.` };
  } catch (e) {
    return erreur(e);
  }
}

/** Revenir à une version : l'état actuel est d'abord enregistré, rien ne se perd. */
export async function restaurerVersion(id: string, versionId: string): Promise<Etat> {
  try {
    const { supabase, ecrans } = await production(id);
    const { data: v } = await supabase.from("elearning_versions").select("numero, snapshot").eq("id", versionId).eq("elearning_id", id).maybeSingle();
    if (!v) return { erreur: "Version introuvable." };
    const inst = v.snapshot as Instantane;
    await sauvegarder(supabase, id, `Avant le retour à la version ${v.numero}`);
    const { supprimer, ecrire } = planRetour(ecrans.map((x) => x.id), inst);
    if (supprimer.length) {
      const { error } = await supabase.from("elearning_ecrans").delete().in("id", supprimer).eq("elearning_id", id);
      if (error) return { erreur: error.message };
    }
    if (ecrire.length) {
      const { error } = await supabase.from("elearning_ecrans").upsert(ecrire.map((x) => ({ ...x, elearning_id: id })));
      if (error) return { erreur: error.message };
    }
    const { error } = await supabase.from("elearnings").update({ storyboard: inst.storyboard }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: `Retour à la version ${v.numero} effectué (l’état d’avant est enregistré).` };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ aperçu protégé (sans compte) */

/** Crée un lien d'aperçu ; le jeton n'est montré qu'une fois (seule son empreinte est gardée). */
export async function creerApercu(id: string, jours: number): Promise<Etat & { lien?: string }> {
  const { profil, supabase } = await exigerElearning();
  if (!estEquipe(profil.role)) return { erreur: "Seule l’équipe crée des liens d’aperçu." };
  const d = (DUREES_APERCU as readonly number[]).includes(jours) ? jours : 7;
  const jeton = nouveauJeton();
  const { error } = await supabase.from("elearning_apercus").insert({
    elearning_id: id, jeton_hash: empreinteJeton(jeton), expire_le: new Date(Date.now() + d * 86400_000).toISOString(),
  });
  if (error) return { erreur: "Lien refusé." };
  rafraichir(id);
  return { ok: `Lien créé, valable ${d} jour(s). Copiez-le maintenant : il ne sera plus affiché.`, lien: `/apercu-elearning/${jeton}` };
}

export async function revoquerApercu(id: string, apercuId: string): Promise<Etat> {
  const { profil, supabase } = await exigerElearning();
  if (!estEquipe(profil.role)) return { erreur: "Seule l’équipe révoque les liens d’aperçu." };
  const { error } = await supabase.from("elearning_apercus").update({ revoque: true }).eq("id", apercuId).eq("elearning_id", id);
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: "Lien révoqué : il ne s’ouvre plus." };
}

