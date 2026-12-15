import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { messageErreurIA } from "@/lib/ia/client";
import { rechercherVeille, type ResultatRecherche } from "@/lib/ia/rechercher-veille";
import { contexteCatalogue, modeles } from "@/lib/programmes";
import {
  filtrerTags,
  FLUX_ACTIFS,
  traiterNoteGeneree,
  verifierSaisieNote,
  type FaitRejete,
  type Flux,
  type SaisieNote,
  type SourceRetenue,
  type StatutNote,
} from "./regles";

export type Source = { id: string; fait: string; url: string; titre: string; extrait_cite: string; date_consultation: string };
export type NoteVeille = {
  id: string;
  flux: Flux;
  titre: string;
  resume: string;
  date_publication: string | null;
  date_veille: string;
  thematique: string | null;
  tags_enjeux: string[];
  tags_secteurs: string[];
  tags_metiers: string[];
  tags_dispositifs: string[];
  statut: StatutNote;
  origine: "manuelle" | "recherche_web" | "cron";
  modele: string | null;
  aucune_source: boolean;
  veille_sources: Source[];
};
export type Execution = {
  id: string;
  declencheur: "manuel" | "cron";
  flux: Flux;
  /** « interrompue » : restée « en cours » plus de 10 minutes (calculé à la lecture). */
  statut: "en_cours" | "reussie" | "sans_source" | "echec" | "interrompue";
  debut: string;
  fin: string | null;
  message: string;
  modele: string | null;
  faits_retenus: number;
  faits_rejetes: number;
  note_id: string | null;
};

export class NoteInvalide extends Error {
  constructor(readonly erreurs: string[]) {
    super(erreurs.join(" "));
  }
}

const COLONNES_NOTE =
  "id, flux, titre, resume, date_publication, date_veille, thematique, tags_enjeux, tags_secteurs, tags_metiers, tags_dispositifs, statut, origine, modele, aucune_source, veille_sources (id, fait, url, titre, extrait_cite, date_consultation)";

export type FiltresVeille = {
  flux?: string; enjeu?: string; secteur?: string; dispositif?: string; metier?: string; statut?: string;
  /** Titre contient */
  q?: string;
  /** Titre ou résumé contient (recherche MCP) */
  texte?: string;
  /** Notes de veille datées de ce jour ou après (AAAA-MM-JJ) */
  depuis?: string;
  limite?: number;
};

export async function listerNotes(supabase: SupabaseClient, f: FiltresVeille = {}): Promise<NoteVeille[]> {
  let req = supabase.from("veille_notes").select(COLONNES_NOTE).order("date_veille", { ascending: false }).limit(f.limite ?? 200);
  if (f.flux) req = req.eq("flux", f.flux);
  if (f.enjeu) req = req.contains("tags_enjeux", [f.enjeu]);
  if (f.secteur) req = req.contains("tags_secteurs", [f.secteur]);
  if (f.dispositif) req = req.contains("tags_dispositifs", [f.dispositif]);
  if (f.metier) req = req.contains("tags_metiers", [f.metier]);
  if (f.statut) req = req.eq("statut", f.statut);
  else req = req.neq("statut", "archivee");
  if (f.q) req = req.ilike("titre", `%${f.q.replace(/[%_]/g, "")}%`);
  if (f.texte) {
    // Caractères réservés de la syntaxe « or » de PostgREST retirés
    const t = f.texte.replace(/[%_,()*\\"]/g, " ").trim();
    if (t) req = req.or(`titre.ilike.%${t}%,resume.ilike.%${t}%`);
  }
  if (f.depuis && /^\d{4}-\d{2}-\d{2}$/.test(f.depuis)) req = req.gte("date_veille", f.depuis);
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as NoteVeille[];
}

export async function chargerNote(supabase: SupabaseClient, id: string) {
  const [{ data: note }, { data: liens }] = await Promise.all([
    supabase.from("veille_notes").select(COLONNES_NOTE).eq("id", id).maybeSingle(),
    supabase.from("idee_notes").select("idees (id, titre, statut, score_total)").eq("note_id", id),
  ]);
  if (!note) return null;
  const idees = (liens ?? []).flatMap((l) => (l.idees ? [l.idees as unknown as { id: string; titre: string; statut: string; score_total: number | null }] : []));
  return { ...(note as NoteVeille), idees };
}

export async function dernieresExecutions(supabase: SupabaseClient, limite = 12): Promise<Execution[]> {
  const { data } = await supabase
    .from("veille_executions")
    .select("id, declencheur, flux, statut, debut, fin, message, modele, faits_retenus, faits_rejetes, note_id")
    .order("debut", { ascending: false })
    .limit(limite);
  const maintenant = Date.now();
  return ((data ?? []) as Execution[]).map((e) =>
    e.statut === "en_cours" && maintenant - new Date(e.debut).getTime() > DUREE_MAX_EXECUTION_MS ? { ...e, statut: "interrompue" as const } : e,
  );
}

/** Métiers déjà employés en tags, pour le filtre. */
export async function metiersConnus(supabase: SupabaseClient): Promise<string[]> {
  const { data } = await supabase.from("veille_notes").select("tags_metiers").neq("statut", "archivee").limit(500);
  return [...new Set((data ?? []).flatMap((n) => n.tags_metiers as string[]))].sort((a, b) => a.localeCompare(b, "fr"));
}

async function enregistrer(
  supabase: SupabaseClient,
  note: Record<string, unknown>,
  sources: SourceRetenue[],
): Promise<string> {
  const { data, error } = await supabase.rpc("enregistrer_note_veille", { p_note: note, p_sources: sources });
  if (error) throw new Error(error.message);
  return data as string;
}

/** Saisie manuelle : refusée (avec les motifs) si un fait n'a pas d'URL valide. */
export async function creerNoteManuelle(supabase: SupabaseClient, s: SaisieNote): Promise<string> {
  const { erreurs, sources } = verifierSaisieNote(s);
  if (erreurs.length) throw new NoteInvalide(erreurs);
  const { tags_enjeux = [], tags_secteurs = [], tags_metiers = [], tags_dispositifs = [] } = s;
  return enregistrer(
    supabase,
    {
      flux: s.flux,
      titre: s.titre.trim(),
      resume: s.resume.trim(),
      date_publication: s.date_publication || null,
      thematique: s.thematique || null,
      ...filtrerTags({ tags_enjeux, tags_secteurs, tags_metiers, tags_dispositifs }),
      origine: "manuelle",
      aucune_source: false,
    },
    sources,
  );
}

export async function changerStatutNote(supabase: SupabaseClient, id: string, statut: StatutNote) {
  const { error } = await supabase.from("veille_notes").update({ statut }).eq("id", id);
  if (error) throw new Error(error.message);
}

export type BilanFlux = { flux: Flux; statut: Execution["statut"]; note_id: string | null; retenus: number; rejetes: FaitRejete[]; message: string };

type Recherche = typeof rechercherVeille;

/**
 * Lance la veille d'un flux : journal d'exécution, recherche web, tri des faits
 * (pas d'URL consultée, pas de fait), enregistrement de la note. Ne lève pas : un
 * échec est consigné dans l'exécution et renvoyé dans le bilan.
 */
type OptionsFlux = { declencheur: "manuel" | "cron"; lancePar?: string | null; rechercher?: Recherche; date?: Date };

export async function executerFlux(supabase: SupabaseClient, flux: Flux, options: OptionsFlux): Promise<BilanFlux> {
  const execId = await ouvrirExecution(supabase, flux, options);
  return poursuivreFlux(supabase, flux, execId, options);
}

/** Inscrit l'exécution « en cours » dans le journal ; renvoie son identifiant. */
export async function ouvrirExecution(supabase: SupabaseClient, flux: Flux, options: Pick<OptionsFlux, "declencheur" | "lancePar">): Promise<string> {
  const { data: exec, error } = await supabase
    .from("veille_executions")
    .insert({ declencheur: options.declencheur, flux, lance_par: options.lancePar ?? null })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return exec.id as string;
}

/** Une exécution « en cours » depuis plus de 10 minutes a été interrompue : elle ne bloque plus le flux. */
export const DUREE_MAX_EXECUTION_MS = 10 * 60 * 1000;

/** Flux dont une exécution est en cours (lancée il y a moins de 10 minutes). */
export async function fluxEnCours(supabase: SupabaseClient, maintenant = new Date()): Promise<Flux[]> {
  const { data } = await supabase
    .from("veille_executions")
    .select("flux")
    .eq("statut", "en_cours")
    .gte("debut", new Date(maintenant.getTime() - DUREE_MAX_EXECUTION_MS).toISOString());
  return [...new Set((data ?? []).map((e) => e.flux as Flux))];
}

/** Recherche, tri des faits et enregistrement de la note d'une exécution déjà ouverte. */
export async function poursuivreFlux(supabase: SupabaseClient, flux: Flux, execId: string, options: OptionsFlux): Promise<BilanFlux> {
  const finir = (maj: Record<string, unknown>) =>
    supabase.from("veille_executions").update({ ...maj, fin: new Date().toISOString() }).eq("id", execId);

  try {
    const [ctx, m, reglages] = await Promise.all([
      contexteCatalogue(supabase),
      modeles(supabase),
      supabase.from("reglages").select("valeur").eq("cle", "veille").maybeSingle(),
    ]);
    const faitsMax = Number((reglages.data?.valeur as { faits_max?: number } | undefined)?.faits_max ?? 8);
    const jour = options.date ?? new Date();
    const resultat: ResultatRecherche = await (options.rechercher ?? rechercherVeille)(flux, ctx, {
      modele: m.courant,
      faitsMax,
      date: jour.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }),
    });
    const t = traiterNoteGeneree(flux, resultat.sortie, {
      consultees: resultat.consultees,
      thematiques: ctx.thematiques.map((x) => x.code),
      aujourdHui: jour,
    });
    const noteId = await enregistrer(
      supabase,
      { ...t.note, origine: options.declencheur === "cron" ? "cron" : "recherche_web", modele: resultat.modele },
      t.sources,
    );
    const statut = t.note.aucune_source ? "sans_source" : "reussie";
    const message = t.note.aucune_source
      ? "Aucune source vérifiable : la note l’indique, aucun fait n’est rapporté."
      : `${t.sources.length} fait(s) sourcé(s)${t.rejetes.length ? `, ${t.rejetes.length} écarté(s) faute de source vérifiable` : ""}.`;
    await finir({
      statut,
      note_id: noteId,
      modele: resultat.modele,
      usage: resultat.usage,
      faits_retenus: t.sources.length,
      faits_rejetes: t.rejetes.length,
      message,
    });
    return { flux, statut, note_id: noteId, retenus: t.sources.length, rejetes: t.rejetes, message };
  } catch (e) {
    const message = messageErreurIA(e);
    await finir({ statut: "echec", message });
    return { flux, statut: "echec", note_id: null, retenus: 0, rejetes: [], message };
  }
}

/** Lance plusieurs flux en parallèle. */
export async function executerVeille(
  supabase: SupabaseClient,
  flux: readonly Flux[] = FLUX_ACTIFS,
  options: Parameters<typeof executerFlux>[2],
): Promise<BilanFlux[]> {
  return Promise.all(flux.map((f) => executerFlux(supabase, f, options)));
}
