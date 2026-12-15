import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Critere } from "@/lib/scoring";
import { verifierIdee, type Argument, type IdeeSaisie } from "./regles";
import type { Dispositif, StatutIdee } from "./referentiel";

/** Note saisie ou proposée pour un critère, sur le poids actuel du critère. */
export type NoteCritere = { critere: string; note: number; justification: string };

export type NoteVeille = { id: string; titre: string; resume: string; flux: string; sources: { url: string; titre: string; fait?: string }[] };

export type Idee = {
  id: string;
  titre: string;
  description: string;
  objectif: string;
  enjeu: string;
  secteur: string;
  thematique: string | null;
  catalogue: "socle" | "niche";
  public_cible: string;
  dispositifs: Dispositif[];
  duree_indicative: string;
  arguments: Argument[];
  risques: string[];
  statut: StatutIdee;
  motif_rejet: string | null;
  origine: string;
  alerte_plateau: boolean;
  score_total: number | null;
  modele: string | null;
  notes_source: string;
  created_at: string;
  updated_at: string;
  scores: { critere: string; poids: number; note: number; justification: string }[];
  notes: NoteVeille[];
  programme: { id: string; ref: string | null; titre: string } | null;
};

export async function criteres(supabase: SupabaseClient): Promise<Critere[]> {
  const { data, error } = await supabase.from("score_criteres").select("code, libelle, poids").order("ordre");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export class IdeeInvalide extends Error {}

/**
 * Applique les règles ESME puis enregistre l'idée (création si `id` est nul).
 * Une thématique exclue ne bloque pas l'enregistrement : l'idée est rangée « rejetée »
 * avec son motif, pour que l'équipe voie pourquoi. Retourne l'identifiant.
 */
export async function sauverIdee(
  supabase: SupabaseClient,
  saisie: IdeeSaisie,
  scores: NoteCritere[],
  options: { id?: string | null; origine?: "libre" | "veille" | "mcp"; modele?: string | null; notesSource?: string; noteIds?: string[]; statut?: StatutIdee; motifRejet?: string | null },
): Promise<{ id: string; exclusion: string | null; alerte_plateau: boolean }> {
  const verdict = verifierIdee(saisie);
  if (verdict.erreurs.length) throw new IdeeInvalide(verdict.erreurs.join(" "));

  // Le rejet pour thématique exclue l'emporte sur tout autre statut demandé
  const statut: StatutIdee = verdict.exclusion ? "rejetee" : (options.statut ?? "proposee");
  const motif = verdict.exclusion ?? (statut === "rejetee" ? options.motifRejet ?? null : null);
  if (statut === "rejetee" && !motif) throw new IdeeInvalide("Indiquez le motif du rejet.");

  const noteIds = [...new Set([...(options.noteIds ?? []), ...saisie.arguments.flatMap((a) => a.note_ids)])];
  const { data, error } = await supabase.rpc("sauver_idee", {
    p_id: options.id ?? null,
    p_idee: {
      titre: saisie.titre.trim(),
      description: saisie.description.trim(),
      objectif: (saisie.objectif ?? "").trim(),
      catalogue: saisie.catalogue,
      enjeu: saisie.enjeu,
      secteur: saisie.secteur,
      thematique: saisie.thematique ?? "",
      public_cible: saisie.public_cible.trim(),
      dispositifs: saisie.dispositifs,
      duree_indicative: saisie.duree_indicative.trim(),
      arguments: saisie.arguments.filter((a) => a.texte.trim()),
      risques: saisie.risques.map((r) => r.trim()).filter(Boolean),
      statut,
      motif_rejet: motif ?? "",
      origine: options.origine ?? "libre",
      alerte_plateau: verdict.alerte_plateau,
      modele: options.modele ?? "",
      notes_source: options.notesSource ?? "",
    },
    p_scores: scores,
    p_notes: noteIds,
  });
  if (error) throw new Error(error.message);
  return { id: data as string, exclusion: verdict.exclusion, alerte_plateau: verdict.alerte_plateau };
}

/** Change le statut d'une idée (retenue, rejetée avec motif, remise en proposition). */
export async function changerStatut(supabase: SupabaseClient, id: string, statut: StatutIdee, motif: string | null) {
  if (statut === "rejetee" && !motif?.trim()) throw new IdeeInvalide("Indiquez le motif du rejet.");
  const { data: idee } = await supabase.from("idees").select("titre, description, thematique, motif_rejet").eq("id", id).single();
  if (!idee) throw new IdeeInvalide("Idée introuvable.");
  // Une idée hors périmètre ne peut pas être repêchée
  if (statut !== "rejetee" && idee.motif_rejet?.startsWith("Thématique hors périmètre")) {
    throw new IdeeInvalide(`${idee.motif_rejet} Elle ne peut pas être retenue.`);
  }
  const { error } = await supabase
    .from("idees")
    .update({ statut, motif_rejet: statut === "rejetee" ? motif!.trim() : null })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

const COLONNES = "id, titre, description, objectif, enjeu, secteur, thematique, catalogue, public_cible, dispositifs, duree_indicative, arguments, risques, statut, motif_rejet, origine, alerte_plateau, score_total, modele, notes_source, created_at, updated_at";

type Ligne = Omit<Idee, "scores" | "notes" | "programme" | "score_total"> & { score_total: number | string | null };

function versIdee(l: Ligne, scores: Idee["scores"], notes: NoteVeille[], programme: Idee["programme"]): Idee {
  return {
    ...l,
    score_total: l.score_total === null ? null : Number(l.score_total),
    scores: scores.map((s) => ({ ...s, note: Number(s.note) })),
    notes,
    programme,
  };
}

export type FiltresIdees = { statut?: string; catalogue?: string; enjeu?: string; thematique?: string };

/** Idées triées par note décroissante, avec leurs notes par critère (pour la liste et l'export). */
export async function listerIdees(supabase: SupabaseClient, filtres: FiltresIdees = {}): Promise<Idee[]> {
  let q = supabase.from("idees").select(`${COLONNES}, scores (critere, poids, note, justification)`);
  if (filtres.statut) q = q.eq("statut", filtres.statut);
  if (filtres.catalogue) q = q.eq("catalogue", filtres.catalogue);
  if (filtres.enjeu) q = q.eq("enjeu", filtres.enjeu);
  if (filtres.thematique) q = q.eq("thematique", filtres.thematique);
  const { data, error } = await q.order("score_total", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map(({ scores, ...l }) => versIdee(l as Ligne, (scores ?? []) as Idee["scores"], [], null));
}

export async function chargerIdee(supabase: SupabaseClient, id: string): Promise<Idee | null> {
  const { data, error } = await supabase
    .from("idees")
    .select(`${COLONNES}, scores (critere, poids, note, justification), idee_notes (veille_notes (id, titre, resume, flux, veille_sources (url, titre)))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const { scores, idee_notes, ...l } = data as unknown as Ligne & {
    scores: Idee["scores"];
    idee_notes: { veille_notes: { id: string; titre: string; resume: string; flux: string; veille_sources: { url: string; titre: string }[] } | null }[];
  };
  const notes = idee_notes
    .map((n) => n.veille_notes)
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .map(({ veille_sources, ...n }) => ({ ...n, sources: veille_sources ?? [] }));
  const { data: prog } = await supabase.from("programmes").select("id, ref, titre").eq("idee_id", id).limit(1).maybeSingle();
  return versIdee(l, scores, notes, prog ?? null);
}

/** Notes de veille proposées comme matière à idées (les plus récentes d'abord). */
export async function notesVeilleRecentes(supabase: SupabaseClient, limite = 40): Promise<NoteVeille[]> {
  const { data } = await supabase
    .from("veille_notes")
    .select("id, titre, resume, flux, veille_sources (url, titre, fait)")
    .eq("aucune_source", false)
    .neq("statut", "archivee")
    .order("date_veille", { ascending: false })
    .limit(limite);
  return (data ?? []).map(({ veille_sources, ...n }) => ({ ...n, sources: veille_sources ?? [] }));
}
