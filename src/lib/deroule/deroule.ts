import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fiche } from "@/lib/fiche/schema";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { DerouleSchema, LigneDerouleSchema, type Deroule, type LigneDeroule } from "@/lib/pipeline/schemas";

/** D'où vient le déroulé affiché : modifié dans l'onglet, rédigé par le pipeline, ou de départ. */
export type OrigineDeroule = "modifie" | "pipeline" | "depart";

export type DerouleCourant = {
  fiche: Fiche;
  reference: string | null;
  thematique: string | null;
  deroule: Deroule;
  origine: OrigineDeroule;
  majLe: string | null;
};

/**
 * Le déroulé de référence d'une formation, partagé par l'onglet, les exports Excel et PDF et
 * la rédaction des livrables : la version modifiée à la main si elle existe, sinon celle du
 * pipeline (étape du déroulé détaillé), sinon le déroulé de départ construit depuis la fiche.
 */
export async function chargerDeroule(supabase: SupabaseClient, programmeId: string): Promise<DerouleCourant | null> {
  const [p, { data: modifie }] = await Promise.all([
    chargerPipeline(supabase, programmeId),
    supabase.from("programme_deroules").select("deroule, updated_at").eq("programme_id", programmeId).maybeSingle(),
  ]);
  if (!p?.programme.fiche) return null;
  const base = { fiche: p.programme.fiche, reference: p.programme.ref, thematique: p.programme.thematique };
  const lu = modifie ? DerouleSchema.safeParse(modifie.deroule) : null;
  if (lu?.success) return { ...base, deroule: lu.data, origine: "modifie", majLe: modifie!.updated_at };
  const r = sortieExportable<Deroule>(p, ETAPE_DEROULE);
  if (!("erreur" in r)) return { ...base, deroule: r.sortie, origine: "pipeline", majLe: null };
  return { ...base, deroule: derouleDeDepart(p.programme.fiche, p.programme.thematique), origine: "depart", majLe: null };
}

export const LIBELLES_ORIGINE: Record<OrigineDeroule, string> = {
  modifie: "Modifié par l’équipe",
  pipeline: "Rédigé par la conception guidée",
  depart: "Déroulé de départ",
};

/** Opérations sur le déroulé (pures, testées) : la copie renvoyée remplace l'ancienne. */
export type OperationDeroule =
  | { op: "remplacer"; bloc: number; ligne: number; valeur: LigneDeroule }
  | { op: "ajouter"; bloc: number; apres: number }
  | { op: "supprimer"; bloc: number; ligne: number }
  | { op: "objectif"; valeur: string };

export const LIGNE_VIDE: LigneDeroule = {
  horaire: "", duree_heures: 0.5, objectif_general: "Nouvelle séquence", sous_objectifs: "", methodes: "", contenus: "", ressources: "", evaluation: "",
};

export function appliquerOperation(d: Deroule, o: OperationDeroule): Deroule {
  const copie: Deroule = structuredClone(d);
  if (o.op === "objectif") {
    copie.objectif_strategique = o.valeur.trim();
    return copie;
  }
  const bloc = copie.blocs[o.bloc];
  if (!bloc) throw new Error("Bloc introuvable dans le déroulé.");
  if (o.op === "remplacer") {
    if (!bloc.lignes[o.ligne]) throw new Error("Séquence introuvable dans le déroulé.");
    bloc.lignes[o.ligne] = LigneDerouleSchema.parse(o.valeur);
  } else if (o.op === "ajouter") {
    bloc.lignes.splice(Math.min(Math.max(o.apres + 1, 0), bloc.lignes.length), 0, { ...LIGNE_VIDE });
  } else {
    if (!bloc.lignes[o.ligne]) throw new Error("Séquence introuvable dans le déroulé.");
    if (bloc.lignes.length === 1) throw new Error("Un bloc garde au moins une séquence.");
    bloc.lignes.splice(o.ligne, 1);
  }
  return copie;
}
