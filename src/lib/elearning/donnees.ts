import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fiche } from "@/lib/fiche/schema";
import { DerouleSchema, type Deroule } from "@/lib/pipeline/schemas";
import { chargerDeroule } from "@/lib/deroule/deroule";
import {
  empreinteDeroule, lireReglages, sequencesDuDeroule,
  type Decision, type EtapeElearning, type FormatElearning, type LigneTransposition, type ObjectifDistanceIA,
  type ReglagesElearning, type StatutElearning,
} from "./regles";
import type { FormationConcurrente } from "./benchmark";
import type { Cadrage } from "./prompts";
import type { Relecture } from "./relecture";
import type { Ecran, Storyboard } from "./storyboard";
import { assemblerCours, type CoursLecteur } from "./lecteur";
import { mentions as mentionsLegales } from "@/lib/programmes";
import { lignesSimples, NOM_VALIDATION_SIMPLE, type SourceSimple } from "./simple";

export async function reglagesElearning(supabase: SupabaseClient): Promise<ReglagesElearning> {
  const { data } = await supabase.from("reglages").select("valeur").eq("cle", "elearning").maybeSingle();
  return lireReglages(data?.valeur);
}

export type Generation = {
  tache: "recommandation" | "benchmark" | "transposition" | "proposition" | "storyboard" | "production" | "relecture";
  libelle: string;
  statut: "en_cours" | "pret" | "echec";
  message?: string;
  par?: string;
  debut: string;
  /** Dernier signe de vie d'une tâche longue (rédaction relayée module par module). */
  maj?: string;
  fin?: string;
  /** Production des activités : modules qui restent à produire, dans l'ordre. */
  file?: number[];
  /** Nombre de modules à produire au lancement (pour l'avancement). */
  total?: number;
};

/** Une tâche sans signe de vie depuis plus de 8 minutes a été interrompue (fonction arrêtée). */
export const DUREE_MAX_TACHE_MS = 8 * 60 * 1000;
export function tacheEnCours(g: Generation | null, maintenant: number): boolean {
  return Boolean(g && g.statut === "en_cours" && maintenant - new Date(g.maj ?? g.debut).getTime() < DUREE_MAX_TACHE_MS);
}

/**
 * Le relais vers la fonction suivante a été refusé (session expirée, serveur injoignable) : la tâche
 * passe en échec avec un message clair au lieu de rester « en cours » sans rien faire. Sans effet si
 * la tâche a changé entre-temps.
 */
export async function relaisInterrompu(supabase: SupabaseClient, id: string, lancement: string, tache: "storyboard" | "production", cause: string) {
  console.error(`Relais e-learning (${tache}) refusé :`, cause);
  const { data } = await supabase.from("elearnings").select("generation").eq("id", id).maybeSingle();
  const g = data?.generation as Generation | null;
  if (!g || g.tache !== tache || g.statut !== "en_cours" || g.debut !== lancement) return;
  const fin = new Date().toISOString();
  const suite = tache === "storyboard" ? "cliquez sur « Reprendre la rédaction » : les modules déjà écrits sont gardés." : "relancez la production des modules restants.";
  await supabase.from("elearnings").update({
    generation: { ...g, statut: "echec", maj: fin, fin, message: `Rédaction interrompue entre deux étapes (${cause}) : ${suite}` },
  }).eq("id", id);
}

export type Validation = { par: string; nom: string; le: string };

export type Elearning = {
  id: string;
  programme_id: string;
  titre: string;
  objectifs: string[];
  source_deroule: Deroule;
  source_origine: "modifie" | "pipeline" | "depart";
  source_empreinte: string;
  format: FormatElearning | null;
  duree_visee_min: number | null;
  public_cible: string;
  contexte_metier: string;
  equipement: string;
  recommandation: { format: FormatElearning; raisons: string[]; modele: string } | null;
  benchmark: FormationConcurrente[];
  bilan: { objectifs?: ObjectifDistanceIA[]; synthese?: string; modele?: string };
  storyboard: Storyboard;
  /** Mode simple et sa source (support de cours ou déroulé) ; vide en mode avancé. */
  reglages: Record<string, unknown>;
  /** Assistance technique et pédagogique (contacts, délai de réponse) : à remplir, jamais inventée. */
  assistance: { technique?: string; pedagogique?: string; delai?: string };
  etape: EtapeElearning;
  statut: StatutElearning;
  validations: Partial<Record<"transposition" | "storyboard" | "controle", Validation>>;
  generation: Generation | null;
  /** Relecture critique par l'IA (étape « Contrôle et export »). */
  relecture: Relecture | null;
  cree_par: string | null;
  created_at: string;
  updated_at: string;
};

export const cadrageDe = (e: Elearning): Cadrage => ({
  format: e.format, duree_visee_min: e.duree_visee_min, public_cible: e.public_cible, contexte_metier: e.contexte_metier, equipement: e.equipement,
});

export async function chargerElearning(supabase: SupabaseClient, id: string): Promise<{ e: Elearning; lignes: LigneTransposition[]; ref: string | null } | null> {
  const [{ data: e }, { data: lignes }] = await Promise.all([
    supabase.from("elearnings").select("*, programmes(ref)").eq("id", id).maybeSingle(),
    supabase.from("elearning_transpositions").select("*").eq("elearning_id", id),
  ]);
  if (!e) return null;
  const { programmes, ...reste } = e as Elearning & { programmes: { ref: string | null } | null };
  return {
    e: { ...reste, source_deroule: DerouleSchema.parse(reste.source_deroule) },
    lignes: ((lignes ?? []) as LigneTransposition[]).sort((a, b) => a.ordre - b.ordre),
    ref: programmes?.ref ?? null,
  };
}

export type ResumeElearning = Pick<Elearning, "id" | "titre" | "format" | "etape" | "statut" | "updated_at" | "programme_id" | "generation"> & {
  ref: string | null; duree_elearning_min: number;
};

export async function listerElearnings(supabase: SupabaseClient, programmeId?: string): Promise<ResumeElearning[]> {
  let q = supabase.from("elearnings").select("id, titre, format, etape, statut, updated_at, programme_id, generation, programmes(ref), elearning_transpositions(decision, duree_elearning_min)");
  if (programmeId) q = q.eq("programme_id", programmeId);
  const { data } = await q;
  type Brut = ResumeElearning & { programmes: { ref: string | null } | null; elearning_transpositions: { decision: Decision; duree_elearning_min: number }[] };
  return ((data ?? []) as unknown as Brut[])
    .map(({ programmes, elearning_transpositions: t, ...r }) => ({
      ...r,
      ref: programmes?.ref ?? null,
      duree_elearning_min: (t ?? []).reduce((n, l) => n + (l.decision === "elearning" ? l.duree_elearning_min : 0), 0),
    }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export class ErreurElearning extends Error {}

/**
 * Crée la déclinaison e-learning d'une formation. Exige un vrai déroulé (modifié par l'équipe
 * ou rédigé par la conception guidée) : le déroulé de départ n'est qu'un gabarit.
 * Intitulé, objectifs et déroulé sont copiés tels quels ; l'original n'est jamais modifié.
 */
export async function creerElearning(supabase: SupabaseClient, programmeId: string): Promise<string> {
  const d = await chargerDeroule(supabase, programmeId);
  if (!d) throw new ErreurElearning("Formation introuvable, ou sans fiche programme.");
  if (d.origine === "depart") {
    throw new ErreurElearning("Cette formation n’a pas encore de vrai déroulé pédagogique : lancez d’abord la conception guidée (ou modifiez le déroulé), puis créez l’e-learning.");
  }
  if (!sequencesDuDeroule(d.deroule).length) throw new ErreurElearning("Le déroulé ne contient aucune séquence.");
  const fiche: Fiche = d.fiche;
  const { data, error } = await supabase
    .from("elearnings")
    .insert({
      programme_id: programmeId,
      titre: fiche.titre,
      objectifs: fiche.objectifs,
      source_deroule: d.deroule,
      source_origine: d.origine,
      source_empreinte: empreinteDeroule(d.deroule),
      public_cible: fiche.public_cible,
    })
    .select("id")
    .single();
  if (error || !data) throw new ErreurElearning(`Création impossible : ${error?.message ?? "inconnue"}.`);
  return data.id as string;
}

/**
 * Crée un module en mode simple, prêt à être rédigé : format 100 % e-learning, lignes de
 * transposition construites sans IA (voir `lignesSimples`), transposition validée d'office.
 * Fonctionne aussi avec un déroulé de départ, puisque le contenu peut venir du support de cours.
 */
export async function creerElearningSimple(
  supabase: SupabaseClient, programmeId: string, source: SourceSimple, auteur: { id: string; nom: string },
): Promise<string> {
  const d = await chargerDeroule(supabase, programmeId);
  if (!d) throw new ErreurElearning("Formation introuvable, ou sans fiche programme.");
  const lignes = lignesSimples(source, d.deroule);
  if (!lignes.some((l) => l.decision === "elearning")) throw new ErreurElearning("Le déroulé ne contient aucune séquence de formation à reprendre.");
  const fiche: Fiche = d.fiche;
  const le = new Date().toISOString();
  const { data, error } = await supabase
    .from("elearnings")
    .insert({
      programme_id: programmeId,
      titre: fiche.titre,
      objectifs: fiche.objectifs,
      source_deroule: d.deroule,
      source_origine: d.origine,
      source_empreinte: empreinteDeroule(d.deroule),
      public_cible: fiche.public_cible,
      format: "integral",
      reglages: { mode: "simple", source },
      etape: "storyboard",
      validations: { transposition: { par: auteur.id, nom: NOM_VALIDATION_SIMPLE, le } },
    })
    .select("id")
    .single();
  if (error || !data) throw new ErreurElearning(`Création impossible : ${error?.message ?? "inconnue"}.`);
  const id = data.id as string;
  await ecrireTransposition(supabase, id, lignes);
  return id;
}

/** Remplace toutes les lignes de transposition (une par séquence du déroulé copié). */
export async function ecrireTransposition(supabase: SupabaseClient, id: string, lignes: LigneTransposition[]) {
  const { error: e1 } = await supabase.from("elearning_transpositions").delete().eq("elearning_id", id);
  if (e1) throw new ErreurElearning(e1.message);
  if (!lignes.length) return;
  const { error } = await supabase.from("elearning_transpositions").insert(lignes.map((l) => ({ ...versLigneBase(l), elearning_id: id })));
  if (error) throw new ErreurElearning(error.message);
}

/** Les seules colonnes écrites (une ligne relue en base porte aussi id et horodatages). */
export function versLigneBase(l: LigneTransposition): LigneTransposition {
  return {
    ordre: l.ordre, bloc: l.bloc, ligne: l.ligne, bloc_titre: l.bloc_titre, sequence: l.sequence, objectif: l.objectif, bloom: l.bloom,
    decision: l.decision, type_activite: l.type_activite, activite: l.activite, justification: l.justification,
    duree_presentiel_min: l.duree_presentiel_min, duree_elearning_min: l.duree_elearning_min, alerte: l.alerte, modifie_main: l.modifie_main,
  };
}

/** Les écrans du storyboard, dans l'ordre (module, puis ordre dans le module). */
export async function chargerEcrans(supabase: SupabaseClient, id: string): Promise<Ecran[]> {
  const { data } = await supabase.from("elearning_ecrans").select("id, module, ordre, contenu, a_verifier, modifie_main").eq("elearning_id", id);
  return ((data ?? []) as Ecran[]).sort((a, b) => a.module - b.module || a.ordre - b.ordre);
}

/** Écran avec son activité jouable (étape « Production »). */
export type EcranProduit = Ecran & { activite: unknown; activite_modifiee: boolean };

export async function chargerEcransProduits(supabase: SupabaseClient, id: string): Promise<EcranProduit[]> {
  const { data } = await supabase.from("elearning_ecrans").select("id, module, ordre, contenu, a_verifier, modifie_main, activite, activite_modifiee").eq("elearning_id", id);
  return ((data ?? []) as EcranProduit[]).sort((a, b) => a.module - b.module || a.ordre - b.ordre);
}

/**
 * Le cours tel que le lecteur le reçoit (aperçu ou paquet) : écrans, activités, durées,
 * réglages, mentions légales, assistance. Aucune donnée personnelle.
 */
export async function chargerCoursLecteur(supabase: SupabaseClient, id: string, o: { apercu: boolean }): Promise<CoursLecteur | null> {
  const c = await chargerElearning(supabase, id);
  if (!c) return null;
  const [ecrans, reglages, m, d] = await Promise.all([
    chargerEcransProduits(supabase, id), reglagesElearning(supabase), mentionsLegales(supabase), chargerDeroule(supabase, c.e.programme_id),
  ]);
  return assemblerCours({
    id, titre: c.e.titre, objectifs: c.e.objectifs, prerequis: d?.fiche.prerequis ?? [], storyboard: c.e.storyboard, ecrans,
    mentions: { referente_handicap: m.referente_handicap, contact_handicap: m.contact_handicap, nda: m.nda, nda_mention: m.nda_mention },
    assistance: c.e.assistance ?? {}, seuil: reglages.seuil_reussite, essais: reglages.essais, motsParMinute: reglages.mots_par_minute, apercu: o.apercu,
  });
}
