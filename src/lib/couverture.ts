import type { SupabaseClient } from "@supabase/supabase-js";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";

/**
 * Couverture des livrables : pour chaque formation, ce qui existe déjà (fiche programme,
 * déroulé, support de cours, fiche mémo, exercices). Sert au tableau de bord et aux filtres
 * « avec / sans » de la liste des formations.
 *
 * Règles :
 *  - fiche : la fiche programme est rédigée (rubrique « Programme ») ou un fichier final est déposé ;
 *  - déroulé : toute formation qui a sa fiche a un déroulé (au moins le déroulé construit à
 *    partir de la fiche, consultable et téléchargeable) ; il est « retravaillé » s'il a été modifié
 *    par l'équipe, rédigé par la conception guidée, ou déposé en fichier final ;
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

export type Presence = "avec" | "sans" | "retravaille" | "depart";
export const estPresence = (v: string): v is Presence => ["avec", "sans", "retravaille", "depart"].includes(v);

/** Livrables présents d'une formation ; pour le déroulé, s'il a été retravaillé. */
export type Couverture = { presents: Map<string, Set<Livrable>>; retravailles: Set<string> };

export type SourcesCouverture = {
  fiches: { programme_id: string }[];
  deroules: { programme_id: string }[];
  pipeline: { programme_id: string }[];
  livrables: { programme_id: string; type: string; statut: string }[];
  fichiers: { programme_id: string; rubrique: string }[];
};

/** Calcul pur : programme → livrables présents, et déroulés retravaillés. */
export function calculerCouverture(s: SourcesCouverture): Couverture {
  const m = new Map<string, Set<Livrable>>();
  const retravailles = new Set<string>();
  const ajouter = (id: string, l: Livrable) => {
    if (!m.has(id)) m.set(id, new Set());
    m.get(id)!.add(l);
  };
  // La fiche suffit à construire le déroulé de départ
  for (const f of s.fiches) { ajouter(f.programme_id, "fiche"); ajouter(f.programme_id, "deroule"); }
  for (const d of [...s.deroules, ...s.pipeline]) { ajouter(d.programme_id, "deroule"); retravailles.add(d.programme_id); }
  for (const l of s.livrables) if (l.statut === "pret" && estLivrable(l.type)) ajouter(l.programme_id, l.type);
  for (const f of s.fichiers) {
    if (!estLivrable(f.rubrique)) continue;
    ajouter(f.programme_id, f.rubrique);
    if (f.rubrique === "deroule") retravailles.add(f.programme_id);
  }
  return { presents: m, retravailles };
}

/**
 * Filtres : « avec » / « sans » pour chaque livrable ; pour le déroulé, aussi « retravaillé »
 * et « de départ seulement ». Chaque filtre posé doit être respecté.
 */
export function correspondCouverture(c: Couverture, id: string, filtres: Partial<Record<Livrable, Presence>>): boolean {
  const presents = c.presents.get(id);
  return LIVRABLES.every(([l]) => {
    const f = filtres[l];
    if (!f) return true;
    const a = presents?.has(l) ?? false;
    if (f === "retravaille") return c.retravailles.has(id);
    if (f === "depart") return a && !c.retravailles.has(id);
    return f === "avec" ? a : !a;
  });
}

/** Nombre de formations qui ont chaque livrable, parmi celles données, et déroulés retravaillés. */
export function compterCouverture(ids: string[], c: Couverture): Record<Livrable, number> & { deroules_retravailles: number } {
  const r = { ...(Object.fromEntries(LIVRABLES.map(([l]) => [l, 0])) as Record<Livrable, number>), deroules_retravailles: 0 };
  for (const id of ids) {
    for (const l of c.presents.get(id) ?? []) r[l]++;
    if (c.retravailles.has(id)) r.deroules_retravailles++;
  }
  return r;
}

/** Lecture en base (droits de l'utilisateur : chacun ne voit que les formations qu'il peut lire). */
export async function chargerCouverture(supabase: SupabaseClient): Promise<Couverture> {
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
