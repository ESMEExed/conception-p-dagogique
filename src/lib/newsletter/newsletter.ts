import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { genererNewsletter, type NoteNewsletter } from "@/lib/ia/generer-newsletter";
import { FLUX, type Flux } from "@/lib/veille/regles";
import { DUREE_MAX_REDACTION_MS, statutAffiche, traiterNewsletterGeneree, type Corrige, type NewsletterGeneree, type Question, type Rubrique, type Source, type StatutNewsletter } from "./regles";

export type Newsletter = {
  id: string;
  titre: string;
  periode_debut: string;
  periode_fin: string;
  edito: string;
  rubriques: Rubrique[];
  quiz: Question[];
  statut: StatutNewsletter;
  erreur: string | null;
  modele: string | null;
  publiee_le: string | null;
  created_at: string;
  /** Statut à afficher : une rédaction de plus de 10 minutes est « interrompue ». */
  etat: ReturnType<typeof statutAffiche>;
};

const COLONNES = "id, titre, periode_debut, periode_fin, edito, rubriques, quiz, statut, erreur, modele, publiee_le, created_at";
/** Notes de veille au plus, pour garder une requête de taille raisonnable. */
const NOTES_MAX = 60;

export class NewsletterImpossible extends Error {}

export async function listeNewsletters(supabase: SupabaseClient): Promise<Newsletter[]> {
  const { data, error } = await supabase.from("newsletters").select(COLONNES).order("periode_fin", { ascending: false });
  if (error) throw new Error(error.message);
  const maintenant = Date.now();
  return ((data ?? []) as Omit<Newsletter, "etat">[]).map((n) => ({ ...n, etat: statutAffiche(n.statut, n.created_at, maintenant) }));
}

export async function chargerNewsletter(supabase: SupabaseClient, id: string): Promise<Newsletter | null> {
  const { data } = await supabase.from("newsletters").select(COLONNES).eq("id", id).maybeSingle();
  if (!data) return null;
  const n = data as Omit<Newsletter, "etat">;
  return { ...n, etat: statutAffiche(n.statut, n.created_at, Date.now()) };
}

/** Jour suivant une date AAAA-MM-JJ : la borne de fin inclut toute la journée. */
export function lendemain(jour: string): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Notes de veille sourcées de la période, avec leurs repères N1, N2… et les sources de chaque repère. */
export async function notesDeLaPeriode(supabase: SupabaseClient, debut: string, fin: string) {
  const { data, error } = await supabase
    .from("veille_notes")
    .select("id, flux, titre, resume, veille_sources (url, titre, fait)")
    .eq("aucune_source", false)
    .neq("statut", "archivee")
    .gte("date_veille", debut)
    .lt("date_veille", lendemain(fin))
    .order("date_veille", { ascending: false })
    .limit(NOTES_MAX);
  if (error) throw new Error(error.message);
  const reperes = new Map<string, Source[]>();
  const notes: NoteNewsletter[] = (data ?? []).map((n, i) => {
    const repere = `N${i + 1}`;
    const sources = (n.veille_sources ?? []) as { url: string; titre: string | null; fait: string | null }[];
    reperes.set(repere, sources.map((s) => ({ url: s.url, titre: s.titre || s.url })));
    return {
      repere,
      flux: FLUX[n.flux as Flux]?.libelle ?? n.flux,
      titre: n.titre,
      resume: n.resume ?? "",
      faits: sources.map((s) => s.fait).filter((f): f is string => Boolean(f)),
    };
  });
  return { notes, reperes };
}

type Rediger = (d: { debut: string; fin: string; notes: NoteNewsletter[] }, modele: string) => Promise<{ sortie: NewsletterGeneree; modele: string }>;

export const TITRE_EN_REDACTION = "Rédaction en cours…";

/** Rédaction déjà en cours (lancée il y a moins de 10 minutes) : on n'en lance pas une deuxième. */
export async function redactionEnCours(supabase: SupabaseClient, maintenant = Date.now()): Promise<boolean> {
  const { count } = await supabase
    .from("newsletters")
    .select("id", { count: "exact", head: true })
    .eq("statut", "en_redaction")
    .gte("created_at", new Date(maintenant - DUREE_MAX_REDACTION_MS).toISOString());
  return (count ?? 0) > 0;
}

/** Crée le numéro « en rédaction » et renvoie son id : la page peut s'afficher tout de suite. */
export async function ouvrirRedaction(supabase: SupabaseClient, periode: { debut: string; fin: string }): Promise<string> {
  const { data, error } = await supabase
    .from("newsletters")
    .insert({ titre: TITRE_EN_REDACTION, periode_debut: periode.debut, periode_fin: periode.fin, statut: "en_redaction" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

/**
 * Rédige le numéro ouvert à partir de la veille de la période, puis le passe en brouillon
 * avec son corrigé à part. En cas d'échec, le numéro passe en « échec » avec le motif.
 * `rediger` est injectable pour les tests (pas d'appel à l'API).
 */
export async function poursuivreRedaction(
  supabase: SupabaseClient,
  id: string,
  periode: { debut: string; fin: string },
  options: { modele: string; rediger?: Rediger; messageErreur?: (e: unknown) => string },
): Promise<{ id: string; ecarts: string[] }> {
  try {
    const { notes, reperes } = await notesDeLaPeriode(supabase, periode.debut, periode.fin);
    if (!notes.length) throw new NewsletterImpossible("Aucune note de veille sourcée sur cette période : lancez d’abord la veille.");

    const r = await (options.rediger ?? genererNewsletter)({ ...periode, notes }, options.modele);
    const n = traiterNewsletterGeneree(r.sortie, reperes);
    if (!n.rubriques.length) throw new NewsletterImpossible("Aucune rubrique sourcée n’a pu être rédigée. Réessayez.");

    const { error: e1 } = await supabase.from("newsletter_corriges").upsert({ newsletter_id: id, reponses: n.corrige });
    if (e1) throw new Error(e1.message);
    const { error } = await supabase
      .from("newsletters")
      .update({
        titre: n.titre || "La lettre des formateurs",
        edito: n.edito,
        rubriques: n.rubriques,
        quiz: n.quiz,
        modele: r.modele,
        statut: "brouillon",
        erreur: null,
      })
      .eq("id", id);
    if (error) throw new Error(error.message);
    return { id, ecarts: n.ecarts };
  } catch (e) {
    const motif = e instanceof NewsletterImpossible ? e.message : (options.messageErreur?.(e) ?? (e instanceof Error ? e.message : String(e)));
    await supabase.from("newsletters").update({ titre: "Rédaction impossible", statut: "echec", erreur: motif }).eq("id", id);
    throw e;
  }
}

/** Rédige un numéro de bout en bout (cron, tests) : ouverture puis rédaction. */
export async function creerNewsletter(
  supabase: SupabaseClient,
  periode: { debut: string; fin: string },
  options: { modele: string; rediger?: Rediger; messageErreur?: (e: unknown) => string },
): Promise<{ id: string; ecarts: string[] }> {
  const id = await ouvrirRedaction(supabase, periode);
  return poursuivreRedaction(supabase, id, periode, options);
}

export async function corrige(supabase: SupabaseClient, id: string): Promise<Corrige[] | null> {
  const { data, error } = await supabase.rpc("corrige_quiz", { p_newsletter: id });
  if (error) return null;
  return data as Corrige[];
}

export type Participation = { profil_id: string; nom: string; email: string; score: number | null; total: number | null; date: string | null };

/** Suivi pour l'équipe : chaque formateur actif, avec son score s'il a répondu. */
export async function suiviQuiz(supabase: SupabaseClient, id: string): Promise<Participation[]> {
  const [{ data: formateurs }, { data: reponses }] = await Promise.all([
    supabase.from("profils").select("id, nom, email").eq("role", "formateur").eq("actif", true).order("nom"),
    supabase.from("newsletter_reponses").select("profil_id, score, total, created_at").eq("newsletter_id", id),
  ]);
  const parProfil = new Map((reponses ?? []).map((r) => [r.profil_id, r]));
  const liste: Participation[] = (formateurs ?? []).map((f) => {
    const r = parProfil.get(f.id);
    return { profil_id: f.id, nom: f.nom, email: f.email, score: r?.score ?? null, total: r?.total ?? null, date: r?.created_at ?? null };
  });
  // Réponses d'autres rôles (équipe qui teste) : affichées aussi
  for (const r of reponses ?? []) {
    if (!liste.some((l) => l.profil_id === r.profil_id)) {
      liste.push({ profil_id: r.profil_id, nom: "(autre rôle)", email: "", score: r.score, total: r.total, date: r.created_at });
    }
  }
  return liste;
}

export async function maReponse(supabase: SupabaseClient, id: string, profilId: string) {
  const { data } = await supabase
    .from("newsletter_reponses")
    .select("reponses, score, total, created_at")
    .eq("newsletter_id", id)
    .eq("profil_id", profilId)
    .maybeSingle();
  return data as { reponses: number[]; score: number; total: number; created_at: string } | null;
}
