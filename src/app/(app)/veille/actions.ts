"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { FLUX_ACTIFS, NB_FAITS_SAISIE, STATUTS_NOTE, type FaitPropose, type Flux, type StatutNote } from "@/lib/veille/regles";
import { changerStatutNote, creerNoteManuelle, executerVeille, NoteInvalide, type BilanFlux } from "@/lib/veille/veille";

export type EtatNote = { erreurs?: string[] };
export type EtatLancement = { bilans?: Omit<BilanFlux, "rejetes">[]; rejetes?: { flux: Flux; texte: string; motif: string }[]; erreur?: string };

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

/** Lancement manuel : un flux ou tous les flux actifs, en parallèle. */
export async function lancerVeille(_: EtatLancement, form: FormData): Promise<EtatLancement> {
  const profil = await exigerRole("admin", "concepteur");
  if (!iaConfiguree()) return { erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur : la recherche web est indisponible." };
  const choix = texte(form, "flux");
  const flux = choix === "tous" ? FLUX_ACTIFS : FLUX_ACTIFS.filter((f) => f === choix);
  if (!flux.length) return { erreur: "Flux inconnu." };
  const supabase = await supabaseServeur();
  const bilans = await executerVeille(supabase, flux, { declencheur: "manuel", lancePar: profil.id });
  revalidatePath("/veille");
  revalidatePath("/cartographie");
  return {
    bilans: bilans.map((b) => ({ flux: b.flux, statut: b.statut, note_id: b.note_id, retenus: b.retenus, message: b.message })),
    rejetes: bilans.flatMap((b) => b.rejetes.map((r) => ({ flux: b.flux, texte: r.texte, motif: r.motif }))),
  };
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
