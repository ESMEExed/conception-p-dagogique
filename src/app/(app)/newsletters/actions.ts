"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { ouvrirRedaction, poursuivreRedaction, redactionEnCours } from "@/lib/newsletter/newsletter";
import { erreursPublication, periodeMois } from "@/lib/newsletter/regles";

export type EtatGeneration = { erreur?: string };
export type EtatQuiz = { erreur?: string };
export type EtatEdition = { erreurs?: string[]; ok?: boolean };

const texte = (form: FormData, cle: string) => String(form.get(cle) ?? "").trim();
const dateValide = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/**
 * Lance la rédaction d'un numéro à partir de la veille de la période choisie (mois écoulé
 * par défaut). La rédaction (une à deux minutes) se poursuit en arrière-plan après la
 * réponse : l'écran ne reste pas bloqué, la page du numéro se met à jour seule.
 */
export async function genererNumero(_: EtatGeneration, form: FormData): Promise<EtatGeneration> {
  await exigerRole("admin", "concepteur");
  if (!iaConfiguree()) return { erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur." };
  const defaut = periodeMois(new Date());
  const debut = texte(form, "debut") || defaut.debut;
  const fin = texte(form, "fin") || defaut.fin;
  if (!dateValide(debut) || !dateValide(fin) || debut > fin) return { erreur: "Période invalide." };

  const supabase = await supabaseServeur();
  if (await redactionEnCours(supabase)) return { erreur: "Un numéro est déjà en cours de rédaction : patientez une à deux minutes." };
  let id: string;
  try {
    const m = await modeles(supabase);
    id = await ouvrirRedaction(supabase, { debut, fin });
    after(async () => {
      try {
        await poursuivreRedaction(supabase, id, { debut, fin }, { modele: m.conception, messageErreur: messageErreurIA });
      } catch {
        // Le motif est enregistré sur le numéro (statut « échec »)
      }
      try { revalidatePath("/newsletters"); } catch {}
    });
  } catch (e) {
    return { erreur: messageErreurIA(e) };
  }
  revalidatePath("/newsletters");
  redirect(`/newsletters/${id}`);
}

/** Modifie le titre, l'édito et le texte des rubriques d'un brouillon. */
export async function modifierNumero(id: string, _: EtatEdition, form: FormData): Promise<EtatEdition> {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { data: n } = await supabase.from("newsletters").select("rubriques, statut").eq("id", id).single();
  if (!n) return { erreurs: ["Newsletter introuvable."] };
  if (n.statut === "publiee") return { erreurs: ["Un numéro publié n’est plus modifiable."] };
  const titre = texte(form, "titre");
  if (!titre) return { erreurs: ["Le titre est obligatoire."] };
  const rubriques = (n.rubriques as { titre: string; texte: string; sources: unknown[] }[]).map((r, i) => ({
    ...r,
    titre: texte(form, `rubrique_titre_${i}`) || r.titre,
    texte: texte(form, `rubrique_texte_${i}`) || r.texte,
  }));
  const { error } = await supabase.from("newsletters").update({ titre, edito: texte(form, "edito"), rubriques }).eq("id", id);
  if (error) return { erreurs: [error.message] };
  revalidatePath(`/newsletters/${id}`);
  return { ok: true };
}

export async function publierNumero(id: string) {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { data: n } = await supabase.from("newsletters").select("rubriques, quiz").eq("id", id).single();
  if (!n) throw new Error("Newsletter introuvable.");
  const erreurs = erreursPublication({ rubriques: n.rubriques as unknown[], quiz: n.quiz as unknown[] });
  if (erreurs.length) throw new Error(erreurs.join(" "));
  const { error } = await supabase.from("newsletters").update({ statut: "publiee", publiee_le: new Date().toISOString() }).eq("id", id).eq("statut", "brouillon");
  if (error) throw new Error(error.message);
  revalidatePath("/newsletters");
  revalidatePath(`/newsletters/${id}`);
}

export async function supprimerNumero(id: string) {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { error } = await supabase.from("newsletters").delete().eq("id", id).in("statut", ["brouillon", "echec", "en_redaction"]);
  if (error) throw new Error(error.message);
  revalidatePath("/newsletters");
  redirect("/newsletters");
}

/** Réponses d'un formateur : le score est calculé par la base (fonction repondre_quiz). */
export async function repondreQuiz(id: string, nbQuestions: number, _: EtatQuiz, form: FormData): Promise<EtatQuiz> {
  await exigerRole();
  // Une question sans réponse donne NaN (et non 0, qui est un choix valable)
  const reponses = Array.from({ length: nbQuestions }, (_, i) => {
    const v = form.get(`q_${i}`);
    return v === null || v === "" ? Number.NaN : Number(v);
  });
  if (reponses.some((r) => !Number.isInteger(r) || r < 0)) return { erreur: "Répondez à toutes les questions." };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc("repondre_quiz", { p_newsletter: id, p_reponses: reponses });
  if (error) return { erreur: error.message };
  revalidatePath(`/newsletters/${id}`);
  revalidatePath("/newsletters");
  return {};
}
