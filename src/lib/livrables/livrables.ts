import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fiche } from "@/lib/fiche/schema";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import type { Deroule } from "@/lib/pipeline/schemas";
import { planLivrable } from "./plan";
import type { Partie, PartiePlan, TypeLivrable } from "./schemas";
import type { AppelPartie } from "@/lib/ia/generer-livrable";
import { messagePartie, SYSTEME_LIVRABLES } from "./prompts";
import type { SourceSupport } from "./source";

export type StatutLivrable = "en_redaction" | "pret" | "echec";

export type Livrable = {
  id: string;
  type: TypeLivrable;
  statut: StatutLivrable;
  plan: PartiePlan[];
  parties: Partie[];
  erreur: string | null;
  modele: string | null;
  usage: Record<string, number>;
  verrou_jusqua: string | null;
  updated_at: string;
  /** Support du formateur servant de base, ou null (rédigé de zéro). */
  source: SourceSupport | null;
};

/** Durée du verrou d'une rédaction : au-delà, une rédaction interrompue peut être reprise. */
export const VERROU_MS = 5 * 60 * 1000;
const COLONNES = "id, type, statut, plan, parties, erreur, modele, usage, verrou_jusqua, updated_at, source";

export async function chargerLivrables(supabase: SupabaseClient, programmeId: string): Promise<Partial<Record<TypeLivrable, Livrable>>> {
  const { data, error } = await supabase.from("programme_livrables").select(COLONNES).eq("programme_id", programmeId);
  if (error) throw new Error(`Lecture des livrables impossible : ${error.message}`);
  return Object.fromEntries(((data ?? []) as Livrable[]).map((l) => [l.type, l]));
}

/** Rédaction en cours sans processus actif (verrou absent ou expiré) : à reprendre. */
export function aReprendre(l: Pick<Livrable, "statut" | "verrou_jusqua">, maintenant = Date.now()): boolean {
  return l.statut === "en_redaction" && (!l.verrou_jusqua || new Date(l.verrou_jusqua).getTime() < maintenant);
}

/** Rédaction arrêtée depuis longtemps (aucun processus depuis trois verrous) : à relancer. */
export function interrompue(enCours: Livrable[], maintenant = Date.now()): boolean {
  return enCours.length > 0 && enCours.every((l) => aReprendre(l, maintenant) && maintenant - new Date(l.updated_at).getTime() > 3 * VERROU_MS);
}

/** Déroulé de référence : celui du pipeline s'il est terminé, sinon le déroulé de départ. */
export async function derouleDeReference(supabase: SupabaseClient, programmeId: string): Promise<{ fiche: Fiche; reference: string | null; deroule: Deroule } | null> {
  const p = await chargerPipeline(supabase, programmeId);
  if (!p?.programme.fiche) return null;
  const r = sortieExportable<Deroule>(p, ETAPE_DEROULE);
  return {
    fiche: p.programme.fiche,
    reference: p.programme.ref,
    deroule: "erreur" in r ? derouleDeDepart(p.programme.fiche, p.programme.thematique) : r.sortie,
  };
}

/**
 * Ouvre (ou rouvre) la rédaction des livrables demandés : plan établi (la longueur suit la
 * durée des modules), parties vidées ; avec `source`, à partir du support du formateur.
 */
export async function ouvrirLivrables(supabase: SupabaseClient, programmeId: string, types: TypeLivrable[], profilId: string | null, source: SourceSupport | null = null): Promise<void> {
  const ref = await derouleDeReference(supabase, programmeId);
  if (!ref) throw new Error("Cette formation n’a pas encore de fiche programme.");
  for (const type of types) {
    const plan = planLivrable(ref.deroule, type);
    if (!plan.length) throw new Error("Le déroulé ne contient aucun module : complétez-le d’abord.");
    const { error } = await supabase.from("programme_livrables").upsert(
      { programme_id: programmeId, type, statut: "en_redaction", plan, parties: [], erreur: null, usage: {}, verrou_jusqua: null, cree_par: profilId, source },
      { onConflict: "programme_id,type" },
    );
    if (error) throw new Error(`Ouverture de la rédaction impossible : ${error.message}`);
  }
}

/** Prend le verrou du prochain livrable à rédiger (support, puis mémo, puis exercices). */
async function prendreVerrou(supabase: SupabaseClient, programmeId: string): Promise<Livrable | null> {
  const { data } = await supabase.from("programme_livrables").select(COLONNES).eq("programme_id", programmeId).eq("statut", "en_redaction");
  const ordre: TypeLivrable[] = ["support", "memo", "exercices"];
  const candidats = ((data ?? []) as Livrable[]).filter((l) => aReprendre(l)).sort((a, b) => ordre.indexOf(a.type) - ordre.indexOf(b.type));
  for (const c of candidats) {
    const maintenant = new Date();
    const { data: pris } = await supabase
      .from("programme_livrables")
      .update({ verrou_jusqua: new Date(maintenant.getTime() + VERROU_MS).toISOString() })
      .eq("id", c.id)
      .eq("statut", "en_redaction")
      .or(`verrou_jusqua.is.null,verrou_jusqua.lt.${maintenant.toISOString()}`)
      .select(COLONNES);
    if (pris?.length) return pris[0] as Livrable;
  }
  return null;
}

const cumul = (a: Record<string, number>, b: Record<string, number>) =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, (a[k] ?? 0) + (b[k] ?? 0)]));

/**
 * Rédige les parties restantes des livrables en cours, une à une, tant que le budget de temps
 * le permet (une partie prend une à trois minutes). Un verrou empêche deux rédactions
 * simultanées ; la page relance la suite tant qu'il reste des parties.
 */
export async function poursuivreLivrables(
  supabase: SupabaseClient,
  programmeId: string,
  o: { modele: string; appel: AppelPartie; budgetMs: number; messageErreur: (e: unknown) => string },
): Promise<{ reste: boolean }> {
  const debut = Date.now();
  const ref = await derouleDeReference(supabase, programmeId);
  if (!ref) return { reste: false };
  while (Date.now() - debut < o.budgetMs) {
    const l = await prendreVerrou(supabase, programmeId);
    if (!l) return { reste: false };
    const index = l.parties.length;
    try {
      const r = await o.appel({
        modele: o.modele,
        type: l.type,
        system: SYSTEME_LIVRABLES,
        contenu: messagePartie({ fiche: ref.fiche, reference: ref.reference, plan: l.plan, index, type: l.type, source: l.source }),
      });
      const parties = [...l.parties, r.partie as Partie];
      const fini = parties.length >= l.plan.length;
      await supabase
        .from("programme_livrables")
        .update({ parties, statut: fini ? "pret" : "en_redaction", modele: r.modele, usage: cumul(l.usage, r.usage), verrou_jusqua: null })
        .eq("id", l.id);
    } catch (e) {
      await supabase.from("programme_livrables").update({ statut: "echec", erreur: o.messageErreur(e), verrou_jusqua: null }).eq("id", l.id);
    }
  }
  const { count } = await supabase.from("programme_livrables").select("id", { count: "exact", head: true }).eq("programme_id", programmeId).eq("statut", "en_redaction");
  return { reste: (count ?? 0) > 0 };
}
