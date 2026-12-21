import type { Deroule, LigneDeroule } from "@/lib/pipeline/schemas";
import { sequencesDuDeroule, type LigneTransposition } from "./regles";

/**
 * Mode simple : un bouton « Créer le module ». L'outil part du support de cours déposé ou du
 * déroulé, écrit 3 à 5 chapitres au plan classique (objectifs, cours, vérification, à retenir),
 * puis leurs activités, sans étapes de cadrage, de transposition ni de storyboard à valider.
 * Le choix est gardé dans `elearnings.reglages` (aucune colonne nouvelle).
 */

export const ORIGINES_SIMPLE = ["deroule", "support"] as const;
export type OrigineSimple = (typeof ORIGINES_SIMPLE)[number];

export type SourceSimple =
  | { type: "deroule" }
  | { type: "support"; fichier_id: string; nom: string };

export type ReglagesModule = { mode?: "simple"; source?: SourceSimple };

export const LIBELLES_ORIGINE_SIMPLE: Record<OrigineSimple, { titre: string; detail: string }> = {
  support: {
    titre: "À partir du support de cours",
    detail: "Le cours reprend fidèlement le contenu du support déposé (PowerPoint, PDF, Word) : rien n’est inventé.",
  },
  deroule: {
    titre: "À partir du déroulé",
    detail: "Le cours suit les séquences du déroulé pédagogique. Plus le déroulé est détaillé, meilleur est le module.",
  },
};

/** Lit les réglages d'un module : mode simple et source, ou rien (mode avancé). */
export function lireReglagesModule(v: unknown): ReglagesModule {
  if (!v || typeof v !== "object") return {};
  const r = v as { mode?: unknown; source?: { type?: unknown; fichier_id?: unknown; nom?: unknown } };
  if (r.mode !== "simple") return {};
  const s = r.source;
  if (s?.type === "support" && typeof s.fichier_id === "string") {
    return { mode: "simple", source: { type: "support", fichier_id: s.fichier_id, nom: typeof s.nom === "string" ? s.nom : "Support de cours" } };
  }
  return { mode: "simple", source: { type: "deroule" } };
}

export const estSimple = (e: { reglages?: unknown }) => lireReglagesModule(e.reglages).mode === "simple";

/** Les validations posées automatiquement par le mode simple (la validation du contrôle reste humaine). */
export const NOM_VALIDATION_SIMPLE = "Création automatique (mode simple)";

/**
 * Les lignes de « transposition » d'un module simple, écrites pour que le storyboard, la
 * production, les contrôles et les documents fonctionnent sans changement :
 * - à partir du déroulé : chaque séquence d'un module de formation passe en e-learning ;
 *   les blocs avant / après / intersession restent hors du module ;
 * - à partir d'un support : une seule « séquence » S1, le support lui-même.
 */
export function lignesSimples(source: SourceSimple, deroule: Deroule): LigneTransposition[] {
  if (source.type === "support") {
    const sequence: LigneDeroule = {
      horaire: "", duree_heures: 0, objectif_general: `Support de cours « ${source.nom} »`, sous_objectifs: "",
      methodes: "", contenus: "Contenu du support de cours déposé", ressources: source.nom, evaluation: "",
    };
    return [{
      ordre: 1, bloc: 0, ligne: 0, bloc_titre: "Support de cours", sequence, objectif: sequence.objectif_general, bloom: "",
      decision: "elearning", type_activite: "cours", activite: "Plan classique : objectifs, cours, vérification, à retenir",
      justification: "Mode simple : le module suit le support de cours.", duree_presentiel_min: 0, duree_elearning_min: 0,
      alerte: "", modifie_main: false,
    }];
  }
  return sequencesDuDeroule(deroule).map((s) => {
    const dedans = s.type_bloc === "module";
    return {
      ordre: s.ordre, bloc: s.bloc, ligne: s.ligne, bloc_titre: s.bloc_titre, sequence: s.sequence, objectif: s.sequence.objectif_general,
      bloom: "", decision: dedans ? "elearning" : "presentiel", type_activite: dedans ? "cours" : "presentiel",
      activite: dedans ? "Plan classique : objectifs, cours, vérification, à retenir" : "",
      justification: dedans ? "Mode simple : la séquence est reprise dans un chapitre." : "Mode simple : hors du module e-learning.",
      duree_presentiel_min: s.duree_presentiel_min, duree_elearning_min: 0, alerte: "", modifie_main: false,
    };
  });
}
