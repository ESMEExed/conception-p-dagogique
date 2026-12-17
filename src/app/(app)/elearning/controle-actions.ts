"use server";
import { revalidatePath } from "next/cache";
import { exigerElearning } from "@/lib/elearning/acces";
import { chargerElearning, chargerEcransProduits, tacheEnCours, ErreurElearning, type Generation } from "@/lib/elearning/donnees";
import { chargerControle } from "@/lib/elearning/controle";
import { bloquantsQualite } from "@/lib/elearning/qualite";
import { relectureEnArrierePlan } from "@/lib/elearning/relecture-arriere-plan";
import { lireActivite } from "@/lib/elearning/lecteur";
import { BUCKET_MEDIAS, TAILLE_MAX_MEDIA, TYPES_MEDIA, fichierMediaValide, nomMedia } from "@/lib/elearning/medias";
import { identifiantEcran } from "@/lib/elearning/storyboard";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { estEquipe } from "@/lib/roles";
import type { Etat } from "./actions";

const rafraichir = (id: string) => {
  revalidatePath("/elearning");
  revalidatePath(`/elearning/${id}`, "layout");
};
const erreur = (e: unknown): Etat => ({ erreur: e instanceof ErreurElearning ? e.message : messageErreurIA(e) });

async function contexte(id: string) {
  const { profil, supabase } = await exigerElearning();
  const c = await chargerElearning(supabase, id);
  if (!c) throw new ErreurElearning("Module e-learning introuvable.");
  const { data: editable } = await supabase.rpc("peut_editer_elearning", { p_elearning: id });
  return { profil, supabase, ...c, editable: editable === true, equipe: estEquipe(profil.role) };
}

/* ------------------------------------------------------------------ assistance */

const champ = (form: FormData, cle: string, max: number) => String(form.get(cle) ?? "").trim().slice(0, max);

/** Assistance affichée à l'apprenant (contacts et délai) : saisie par l'équipe, jamais inventée. */
export async function enregistrerAssistance(id: string, _: Etat, form: FormData): Promise<Etat> {
  try {
    const { supabase, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs renseignent l’assistance." };
    const assistance = { technique: champ(form, "technique", 300), pedagogique: champ(form, "pedagogique", 300), delai: champ(form, "delai", 120) };
    const { error } = await supabase.from("elearnings").update({ assistance }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Assistance enregistrée." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ relecture critique */

/** Relecture critique par un appel séparé (modèle de conception), en arrière-plan. */
export async function lancerRelecture(id: string): Promise<Etat> {
  try {
    if (!iaConfiguree()) return { erreur: "La clé de l’API Claude n’est pas configurée sur ce serveur." };
    const { supabase, e, profil, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs lancent la relecture critique." };
    if (!e.validations.storyboard) return { erreur: "Validez d’abord le storyboard." };
    if (tacheEnCours(e.generation, Date.now())) return { erreur: `Une tâche est déjà en cours : ${e.generation!.libelle}.` };
    const ecrans = await chargerEcransProduits(supabase, id);
    if (!ecrans.some((x) => x.activite)) return { erreur: "Produisez d’abord les activités : la relecture porte sur les écrans terminés." };
    const debut = new Date().toISOString();
    const g: Generation = { tache: "relecture", libelle: "Relecture critique", statut: "en_cours", par: profil.id, debut, maj: debut };
    const { error } = await supabase.from("elearnings").update({ generation: g }).eq("id", id);
    if (error) return { erreur: error.message };
    await relectureEnArrierePlan(id, debut, profil.nom);
    rafraichir(id);
    return { ok: "Relecture critique lancée : vous serez prévenu(e) dans le centre de notifications." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ validation */

/** Valide le contrôle : aucun point bloquant. Toute modification d'écran retire ensuite la validation. */
export async function validerControle(id: string): Promise<Etat> {
  try {
    const { supabase, profil, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs valident une étape." };
    const d = await chargerControle(supabase, id);
    if (!d) return { erreur: "Module e-learning introuvable." };
    if (!d.e.validations.storyboard) return { erreur: "Le storyboard n’est plus validé : validez-le d’abord." };
    if (tacheEnCours(d.e.generation, Date.now())) return { erreur: `Une tâche est en cours : ${d.e.generation!.libelle}. Attendez la fin.` };
    const b = bloquantsQualite(d.controles);
    if (b.length) return { erreur: `Validation impossible : ${b.length} point(s) bloquant(s). ${b[0].message}` };
    const validations = { ...d.e.validations, controle: { par: profil.id, nom: profil.nom, le: new Date().toISOString() } };
    const { error } = await supabase.from("elearnings").update({ validations, etape: "controle", statut: "valide" }).eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Contrôle validé : l’export est ouvert." };
  } catch (e) {
    return erreur(e);
  }
}

export async function rouvrirControle(id: string): Promise<Etat> {
  try {
    const { supabase, e, equipe } = await contexte(id);
    if (!equipe) return { erreur: "Seuls l’administration et les concepteurs rouvrent une étape." };
    const validations = { ...e.validations };
    delete validations.controle;
    const { error } = await supabase.from("elearnings")
      .update({ validations, ...(e.statut === "valide" ? { statut: "brouillon" } : {}) })
      .eq("id", id);
    if (error) return { erreur: error.message };
    rafraichir(id);
    return { ok: "Contrôle rouvert : l’export est fermé jusqu’à la prochaine validation." };
  } catch (e) {
    return erreur(e);
  }
}

/* ------------------------------------------------------------------ médias */

/** Écran média modifiable, avec son activité. */
async function ecranMedia(id: string, ecranId: string) {
  const c = await contexte(id);
  if (!c.editable) throw new ErreurElearning("Vous ne pouvez pas modifier ce module.");
  if (!c.e.validations.storyboard) throw new ErreurElearning("Validez d’abord le storyboard.");
  if (tacheEnCours(c.e.generation, Date.now())) throw new ErreurElearning("Une rédaction est en cours : attendez la fin.");
  const x = (await chargerEcransProduits(c.supabase, id)).find((y) => y.id === ecranId);
  const a = x ? lireActivite(x.activite) : null;
  if (!x || !a || a.genre !== "media") throw new ErreurElearning("Cet écran n’a pas d’activité « média ».");
  return { ...c, x, a };
}

/** Prépare l'envoi direct du fichier par le navigateur vers le stockage privé. */
export async function preparerDepotMedia(id: string, ecranId: string, nom: string, type: string, taille: number): Promise<{ url?: string; fichier?: string; erreur?: string }> {
  try {
    const { supabase, x } = await ecranMedia(id, ecranId);
    if (!TYPES_MEDIA[type]) return { erreur: "Format non accepté : MP4 ou WebM pour une vidéo, MP3, M4A, OGG ou WAV pour un audio." };
    if (!(taille > 0) || taille > TAILLE_MAX_MEDIA) return { erreur: "Fichier trop lourd : 50 Mo au plus. Compressez-le (vidéo 720p) avant de le déposer." };
    const fichier = nomMedia(identifiantEcran(x), nom, type);
    const { data, error } = await supabase.storage.from(BUCKET_MEDIAS).createSignedUploadUrl(`${id}/${fichier}`, { upsert: true });
    if (error || !data) return { erreur: "Vous ne pouvez pas déposer de média sur ce module." };
    return { url: data.signedUrl, fichier };
  } catch (e) {
    return erreur(e);
  }
}

/** Rattache le fichier reçu à l'activité ; l'ancien fichier, s'il est différent, est retiré du stockage. */
export async function enregistrerMedia(id: string, ecranId: string, fichier: string): Promise<Etat> {
  try {
    if (!fichierMediaValide(fichier)) return { erreur: "Nom de fichier invalide." };
    const { supabase, a } = await ecranMedia(id, ecranId);
    const { data: objets } = await supabase.storage.from(BUCKET_MEDIAS).list(id, { search: fichier });
    if (!objets?.some((o) => o.name === fichier)) return { erreur: "Le fichier n’a pas été reçu : réessayez." };
    const { error } = await supabase.from("elearning_ecrans").update({ activite: { ...a, fichier }, activite_modifiee: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    if (a.fichier && a.fichier !== fichier && fichierMediaValide(a.fichier)) await supabase.storage.from(BUCKET_MEDIAS).remove([`${id}/${a.fichier}`]);
    rafraichir(id);
    return { ok: "Média déposé. Renseignez sa durée dans les réglages de l’écran et vérifiez que le découpage suit bien le son." };
  } catch (e) {
    return erreur(e);
  }
}

export async function retirerMedia(id: string, ecranId: string): Promise<Etat> {
  try {
    const { supabase, a } = await ecranMedia(id, ecranId);
    if (!a.fichier) return { ok: "Aucun média à retirer." };
    const { error } = await supabase.from("elearning_ecrans").update({ activite: { ...a, fichier: "" }, activite_modifiee: true }).eq("id", ecranId).eq("elearning_id", id);
    if (error) return { erreur: error.message };
    if (fichierMediaValide(a.fichier)) await supabase.storage.from(BUCKET_MEDIAS).remove([`${id}/${a.fichier}`]);
    rafraichir(id);
    return { ok: "Média retiré : l’apprenant lira la transcription." };
  } catch (e) {
    return erreur(e);
  }
}
