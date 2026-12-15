"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { FLUX_ACTIFS, NB_FAITS_SAISIE, STATUTS_NOTE, type FaitPropose, type Flux, type StatutNote } from "@/lib/veille/regles";
import { changerStatutNote, creerNoteManuelle, fluxEnCours, NoteInvalide, ouvrirExecution, poursuivreFlux } from "@/lib/veille/veille";

export type EtatNote = { erreurs?: string[] };
export type EtatLancement = { lances?: Flux[]; dejaEnCours?: Flux[]; erreur?: string; jeton?: number };

const texte = (form: FormData, cle: string) => String(form.get(cle) ?? "").trim();

/** Saisie manuelle d'une note : chaque fait doit porter son URL. */
export async function creerNote(_: EtatNote, form: FormData): Promise<EtatNote> {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const faits: FaitPropose[] = Array.from({ length: NB_FAITS_SAISIE }, (_, i) => ({
    texte: texte(form, `fait_${i}`),
    url: texte(form, `url_${i}`),
    titre_source: texte(form, `titre_source_${i}`),
    extrait_cite: texte(form, `extrait_${i}`),
  }));
  let id: string;
  try {
    id = await creerNoteManuelle(supabase, {
      flux: texte(form, "flux"),
      titre: texte(form, "titre"),
      resume: texte(form, "resume"),
      date_publication: texte(form, "date_publication"),
      thematique: texte(form, "thematique"),
      faits,
      tags_enjeux: form.getAll("tags_enjeux").map(String),
      tags_secteurs: form.getAll("tags_secteurs").map(String),
      tags_dispositifs: form.getAll("tags_dispositifs").map(String),
      tags_metiers: texte(form, "tags_metiers").split(/[,;\n]/),
    });
  } catch (e) {
    return { erreurs: e instanceof NoteInvalide ? e.erreurs : [e instanceof Error ? e.message : "Enregistrement impossible."] };
  }
  revalidatePath("/veille");
  redirect(`/veille/${id}`);
}

/**
 * Lancement manuel : un flux ou tous les flux actifs. La recherche (30 s à 2 min) se poursuit
 * en arrière-plan après la réponse : l'écran reste utilisable et « Derniers lancements »
 * affiche « En cours » puis le résultat. Un flux déjà en cours n'est pas relancé.
 */
export async function lancerVeille(_: EtatLancement, form: FormData): Promise<EtatLancement> {
  const profil = await exigerRole("admin", "concepteur");
  if (!iaConfiguree()) return { erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur : la recherche web est indisponible." };
  const choix = texte(form, "flux");
  const demandes = choix === "tous" ? FLUX_ACTIFS : FLUX_ACTIFS.filter((f) => f === choix);
  if (!demandes.length) return { erreur: "Flux inconnu." };
  const supabase = await supabaseServeur();
  const occupes = await fluxEnCours(supabase);
  const aLancer = demandes.filter((f) => !occupes.includes(f));
  const options = { declencheur: "manuel" as const, lancePar: profil.id };
  const executions = await Promise.all(aLancer.map(async (flux) => ({ flux, id: await ouvrirExecution(supabase, flux, options) })));
  if (executions.length) {
    after(async () => {
      await Promise.all(executions.map((e) => poursuivreFlux(supabase, e.flux, e.id, options)));
      try {
        revalidatePath("/veille");
        revalidatePath("/cartographie");
      } catch {
        // La page se rafraîchit d'elle-même pendant le suivi : rien de bloquant.
      }
    });
  }
  revalidatePath("/veille");
  return { lances: aLancer, dejaEnCours: demandes.filter((f) => occupes.includes(f)), jeton: Date.now() };
}

export async function changerStatutVeille(id: string, form: FormData) {
  await exigerRole("admin", "concepteur");
  const statut = texte(form, "statut");
  if (!(statut in STATUTS_NOTE)) return;
  await changerStatutNote(await supabaseServeur(), id, statut as StatutNote);
  revalidatePath("/veille");
  revalidatePath(`/veille/${id}`);
}

export async function supprimerNote(id: string) {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { error } = await supabase.from("veille_notes").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/veille");
  redirect("/veille");
}
