import type { SupabaseClient } from "@supabase/supabase-js";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";

/**
 * Couverture des livrables : pour chaque formation, ce qui existe déjà (fiche programme,
 * déroulé, support de cours, fiche mémo, exercices). Sert au tableau de bord et aux filtres
 * « avec / sans » de la liste des formations.
 *
 * Règles :
 *  - fiche : la fiche programme est rédigée (rubrique « Programme ») ou un fichier final est déposé ;
 *  - déroulé : un vrai déroulé (modifié par l'équipe, ou rédigé par la conception guidée), ou un
 *    fichier final déposé ; le « déroulé de départ » automatique ne compte pas ;
 *  - support, fiche mémo, exercices : livrable prêt, ou fichier final déposé dans la rubrique.
 */
export const LIVRABLES = [
  ["fiche", "Fiche programme"],
  ["deroule", "Déroulé"],
  ["support", "Support de cours"],
  ["memo", "Fiche mémo"],
  ["exercices", "Exercices"],
] as const;

export type Livrable = (typeof LIVRABLES)[number][0];
export const LIBELLES_LIVRABLE = Object.fromEntries(LIVRABLES) as Record<Livrable, string>;
export const estLivrable = (v: string): v is Livrable => LIVRABLES.some(([l]) => l === v);

export type Presence = "avec" | "sans";
export const estPresence = (v: string): v is Presence => v === "avec" || v === "sans";

export type SourcesCouverture = {
  fiches: { programme_id: string }[];
  deroules: { programme_id: string }[];
  pipeline: { programme_id: string }[];
  livrables: { programme_id: string; type: string; statut: string }[];
  fichiers: { programme_id: string; rubrique: string }[];
};

/** Calcul pur : programme → livrables présents. */
export function calculerCouverture(s: SourcesCouverture): Map<string, Set<Livrable>> {
  const m = new Map<string, Set<Livrable>>();
  const ajouter = (id: string, l: Livrable) => {
    if (!m.has(id)) m.set(id, new Set());
    m.get(id)!.add(l);
  };
  for (const f of s.fiches) ajouter(f.programme_id, "fiche");
  for (const d of s.deroules) ajouter(d.programme_id, "deroule");
  for (const p of s.pipeline) ajouter(p.programme_id, "deroule");
  for (const l of s.livrables) if (l.statut === "pret" && estLivrable(l.type)) ajouter(l.programme_id, l.type);
  for (const f of s.fichiers) if (estLivrable(f.rubrique)) ajouter(f.programme_id, f.rubrique);
  return m;
}

/** Filtres « avec / sans » : chaque filtre posé doit être respecté. */
export function correspondCouverture(presents: Set<Livrable> | undefined, filtres: Partial<Record<Livrable, Presence>>): boolean {
  return LIVRABLES.every(([l]) => {
    const f = filtres[l];
    if (!f) return true;
    const a = presents?.has(l) ?? false;
    return f === "avec" ? a : !a;
  });
}

/** Nombre de formations qui ont chaque livrable, parmi celles données. */
export function compterCouverture(ids: string[], couverture: Map<string, Set<Livrable>>): Record<Livrable, number> {
  const r = Object.fromEntries(LIVRABLES.map(([l]) => [l, 0])) as Record<Livrable, number>;
  for (const id of ids) for (const l of couverture.get(id) ?? []) r[l]++;
  return r;
}

/** Lecture en base (droits de l'utilisateur : chacun ne voit que les formations qu'il peut lire). */
export async function chargerCouverture(supabase: SupabaseClient): Promise<Map<string, Set<Livrable>>> {
  const [fiches, deroules, pipeline, livrables, fichiers] = await Promise.all([
    supabase.from("programme_sections").select("programme_id").eq("type", "programme").limit(10000),
    supabase.from("programme_deroules").select("programme_id").limit(10000),
    supabase.from("pipeline_etapes").select("programme_id").eq("etape", ETAPE_DEROULE).eq("statut", "termine").not("sortie", "is", null).limit(10000),
    supabase.from("programme_livrables").select("programme_id, type, statut").eq("statut", "pret").limit(10000),
    supabase.from("programme_fichiers").select("programme_id, rubrique").eq("final", true).limit(10000),
  ]);
  return calculerCouverture({
    fiches: fiches.data ?? [],
    deroules: deroules.data ?? [],
    pipeline: pipeline.data ?? [],
    livrables: livrables.data ?? [],
    fichiers: fichiers.data ?? [],
  });
}
