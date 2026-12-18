/**
 * Module e-learning : vocabulaire, règles de transposition et calculs (fonctions pures, testées).
 * C'est le déroulé pédagogique qui commande : chaque ligne de transposition vient d'une
 * séquence du déroulé, repérée par son bloc et sa position.
 */
import { createHash } from "node:crypto";
import * as z from "zod/v4";
import { NIVEAUX_BLOOM, type Deroule, type LigneDeroule } from "@/lib/pipeline/schemas";

/* ------------------------------------------------------------------ vocabulaire */

export const FORMATS = ["integral", "mixte", "avant_apres"] as const;
export type FormatElearning = (typeof FORMATS)[number];
export const LIBELLES_FORMAT: Record<FormatElearning, { titre: string; detail: string }> = {
  integral: { titre: "100 % e-learning", detail: "Tout le parcours en autonomie, avec assistance." },
  mixte: { titre: "Mixte (blended)", detail: "Notions et entraînement en e-learning ; pratique et échanges en présentiel ou en classe virtuelle." },
  avant_apres: { titre: "Avant / après la session", detail: "Module court de préparation, et module d’ancrage après la formation." },
};

export const ETAPES = ["cadrage", "transposition", "storyboard", "production", "controle"] as const;
export type EtapeElearning = (typeof ETAPES)[number] | "exporte";
export const LIBELLES_ETAPE: Record<EtapeElearning, string> = {
  cadrage: "Cadrage",
  transposition: "Transposition",
  storyboard: "Storyboard",
  production: "Production",
  controle: "Contrôle et export",
  exporte: "Exporté",
};
/** Étapes conclues par une validation humaine. */
export const ETAPES_VALIDEES = ["transposition", "storyboard", "controle"] as const;

export const STATUTS = ["brouillon", "revue_formateur", "valide", "publie"] as const;
export type StatutElearning = (typeof STATUTS)[number];
export const LIBELLES_STATUT: Record<StatutElearning, string> = {
  brouillon: "Brouillon",
  revue_formateur: "En revue formateur",
  valide: "Validé",
  publie: "Publié",
};

export const DECISIONS = ["elearning", "synchrone", "presentiel", "non_transposable"] as const;
export type Decision = (typeof DECISIONS)[number];
export const LIBELLES_DECISION: Record<Decision, string> = {
  elearning: "E-learning",
  synchrone: "Temps synchrone (classe virtuelle)",
  presentiel: "Présentiel",
  non_transposable: "Non transposable",
};

/** Bibliothèque d'activités (section 6), plus les temps synchrones et le présentiel. */
export const TYPES_ACTIVITE = [
  "objectifs_module",
  "cours",
  "synthese_a_retenir",
  "situation_pari",
  "apport_explorable",
  "demonstration_a_refaire",
  "enquete_dossier",
  "cas_decisions",
  "scenario_embranchements",
  "recherche_erreurs",
  "tri_classement",
  "zones_explorer",
  "curseur_estimation",
  "production_autoevaluation",
  "qcm",
  "recul_synthese",
  "media",
  "points_de_vue_experts",
  "positionnement",
  "classe_virtuelle",
  "forum",
  "presentiel",
] as const;
export type TypeActivite = (typeof TYPES_ACTIVITE)[number];
export const LIBELLES_ACTIVITE: Record<TypeActivite, string> = {
  objectifs_module: "Objectifs du module",
  cours: "Partie de cours (texte, exemple, schéma)",
  synthese_a_retenir: "Synthèse : à retenir",
  situation_pari: "Situation déstabilisante ou pari",
  apport_explorable: "Écrans courts et schéma à explorer",
  demonstration_a_refaire: "Démonstration pas à pas, puis à refaire",
  enquete_dossier: "Enquête dans un dossier de documents",
  cas_decisions: "Cas à décisions successives",
  scenario_embranchements: "Scénario à embranchements",
  recherche_erreurs: "Recherche d’erreurs",
  tri_classement: "Tri, classement, mise en ordre",
  zones_explorer: "Schéma à zones à explorer",
  curseur_estimation: "Curseur d’estimation",
  production_autoevaluation: "Production guidée et auto-évaluation",
  qcm: "QCM, choix multiples, texte à trous",
  recul_synthese: "Question de recul et carte de synthèse",
  media: "Audio ou vidéo (script et découpage)",
  points_de_vue_experts: "Confrontation de points de vue d’experts",
  positionnement: "Positionnement initial",
  classe_virtuelle: "Classe virtuelle",
  forum: "Forum de la plateforme",
  presentiel: "À garder en présentiel",
};

/**
 * Table guide de la transposition (section 4). L'IA peut s'en écarter en le justifiant.
 * Les appuis théoriques reprennent les auteurs cités par le cahier des charges.
 */
export const GUIDE_TRANSPOSITION: readonly { deroule: string; elearning: string; appui: string }[] = [
  { deroule: "Ouverture, recueil des représentations", elearning: "Situation déstabilisante ou pari : l’apprenant se prononce, puis découvre l’écart avec la réalité", appui: "Vygotsky" },
  { deroule: "Apport théorique", elearning: "Partie de cours : 2 à 4 écrans de 150 à 250 mots, exemple concret du métier, schéma, à retenir ; puis questions de vérification", appui: "Gagné" },
  { deroule: "Démonstration du formateur", elearning: "Démonstration pas à pas commentée, puis la même tâche à refaire avec de moins en moins d’aide", appui: "Bandura, étayage" },
  { deroule: "Découverte, recherche", elearning: "Enquête dans un dossier de documents : l’apprenant trouve la règle lui-même", appui: "Bruner" },
  { deroule: "Étude de cas", elearning: "Cas découpé en décisions, avec documents et données à exploiter", appui: "Dewey, Tardif" },
  { deroule: "Jeu de rôle, mise en situation", elearning: "Scénario à embranchements : chaque choix a des conséquences visibles et peut être rejoué", appui: "Kolb" },
  { deroule: "Atelier de production", elearning: "Production guidée sur un modèle téléchargeable, puis auto-évaluation avec une grille et un exemple d’expert", appui: "Tardif" },
  { deroule: "Débat, travail de groupe, retour entre pairs", elearning: "Classe virtuelle ou forum de la plateforme. À défaut, confrontation à plusieurs points de vue d’experts", appui: "Apprentissage entre pairs" },
  { deroule: "Débriefing, synthèse", elearning: "Question de recul, puis carte de synthèse complétée par l’apprenant", appui: "Vygotsky" },
  { deroule: "Pratique sur équipement", elearning: "Non transposable : à garder sur site employeur ou chez un partenaire. Alerte obligatoire", appui: "—" },
];

/* ------------------------------------------------------------------ réglages */

export const VISIBILITES = ["masque", "admin", "tous"] as const;
export type Visibilite = (typeof VISIBILITES)[number];
export const LIBELLES_VISIBILITE: Record<Visibilite, string> = {
  masque: "Masqué (personne ne le voit)",
  admin: "Visible des administrateurs seulement (essais)",
  tous: "Visible de toute l’équipe",
};

export const ReglagesSchema = z.object({
  visibilite: z.enum(VISIBILITES).catch("masque"),
  mots_par_minute: z.number().int().min(80).max(400).catch(200),
  seuil_reussite: z.number().int().min(0).max(100).catch(80),
  essais: z.number().int().min(1).max(10).catch(2),
});
export type ReglagesElearning = z.infer<typeof ReglagesSchema>;
export const lireReglages = (v: unknown): ReglagesElearning => ReglagesSchema.parse(v && typeof v === "object" ? v : {});

/** Le module apparaît-il à ce rôle ? */
export function moduleVisible(r: Pick<ReglagesElearning, "visibilite">, role: string): boolean {
  if (r.visibilite === "tous") return true;
  if (r.visibilite === "admin") return role === "admin";
  return false;
}

/* ------------------------------------------------------------------ séquences du déroulé */

export type Sequence = {
  ordre: number;
  bloc: number;
  ligne: number;
  bloc_titre: string;
  type_bloc: string;
  sequence: LigneDeroule;
  duree_presentiel_min: number;
};

const PAUSE = /\b(pause|d[ée]jeuner|repas)\b/i;

/** Une pause n'est jamais transposée ni comptée. */
export function estPause(l: LigneDeroule): boolean {
  return PAUSE.test(l.objectif_general) && !l.sous_objectifs.trim() && !l.methodes.trim()
    || /^\s*(pause|d[ée]jeuner|repas)\b/i.test(l.objectif_general);
}

/** Les séquences du déroulé, numérotées dans l'ordre (pauses exclues). */
export function sequencesDuDeroule(d: Deroule): Sequence[] {
  const res: Sequence[] = [];
  d.blocs.forEach((b, bi) => b.lignes.forEach((l, li) => {
    if (estPause(l)) return;
    res.push({
      ordre: res.length + 1,
      bloc: bi,
      ligne: li,
      bloc_titre: b.titre,
      type_bloc: b.type,
      sequence: l,
      duree_presentiel_min: Math.round(l.duree_heures * 60),
    });
  }));
  return res;
}

/** Empreinte stable d'une séquence ou d'un déroulé (détection des changements). */
export function empreinte(v: unknown): string {
  return createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 32);
}
export const empreinteDeroule = (d: Deroule) => empreinte({ o: d.objectif_strategique, b: d.blocs });

export type Changement = { nature: "modifiee" | "supprimee" | "ajoutee"; ordre: number; titre: string };

/**
 * Compare le déroulé copié à la création avec le déroulé actuel de la formation : une séquence
 * identique ailleurs n'est pas signalée ; une séquence changée à la même place est « modifiée ».
 */
export function changementsDeroule(source: Deroule, courant: Deroule): Changement[] {
  const avant = sequencesDuDeroule(source);
  const apres = sequencesDuDeroule(courant);
  const cle = (s: Sequence) => empreinte(s.sequence);
  const restants = new Map<string, number>();
  for (const s of apres) restants.set(cle(s), (restants.get(cle(s)) ?? 0) + 1);
  const res: Changement[] = [];
  const nonRetrouves: Sequence[] = [];
  for (const s of avant) {
    const n = restants.get(cle(s)) ?? 0;
    if (n > 0) restants.set(cle(s), n - 1);
    else nonRetrouves.push(s);
  }
  const ajoutees = apres.filter((s) => {
    const n = restants.get(cle(s)) ?? 0;
    if (n > 0) { restants.set(cle(s), n - 1); return true; }
    return false;
  });
  for (const s of nonRetrouves) {
    const memePlace = ajoutees.findIndex((a) => a.bloc === s.bloc && a.ligne === s.ligne);
    if (memePlace >= 0) {
      ajoutees.splice(memePlace, 1);
      res.push({ nature: "modifiee", ordre: s.ordre, titre: s.sequence.objectif_general });
    } else res.push({ nature: "supprimee", ordre: s.ordre, titre: s.sequence.objectif_general });
  }
  for (const a of ajoutees) res.push({ nature: "ajoutee", ordre: a.ordre, titre: a.sequence.objectif_general });
  return res.sort((x, y) => x.ordre - y.ordre);
}

/* ------------------------------------------------------------------ transposition */

export const LigneTranspositionIA = z.object({
  ordre: z.number().int().describe("Numéro de la séquence du déroulé (S1 = 1, S2 = 2…)"),
  bloom: z.enum(NIVEAUX_BLOOM).describe("Niveau de Bloom visé par la séquence"),
  decision: z.enum(DECISIONS),
  type_activite: z.enum(TYPES_ACTIVITE),
  activite: z.string().describe("L’activité proposée, concrète et propre à ce métier, en une ou deux phrases"),
  justification: z.string().describe("Pourquoi ce choix, en une phrase"),
  duree_elearning_min: z.number().int().min(0).max(240).describe("Durée estimée en e-learning (0 si la séquence n’y passe pas)"),
  alerte: z.string().describe("Alerte à afficher (objectif non atteignable à distance, équipement…), sinon chaîne vide"),
});
export type LigneTranspositionIA = z.infer<typeof LigneTranspositionIA>;

export const ObjectifDistanceIA = z.object({
  numero: z.number().int().describe("Numéro de l’objectif dans la fiche (1, 2…)"),
  atteignable_distance: z.boolean(),
  commentaire: z.string().describe("Pourquoi, en une phrase"),
  temps_synchrone: z.string().describe("Temps synchrone proposé si l’objectif n’est pas atteignable seul à distance, sinon chaîne vide"),
});
export type ObjectifDistanceIA = z.infer<typeof ObjectifDistanceIA>;

export const TranspositionIA = z.object({
  sequences: z.array(LigneTranspositionIA),
  objectifs: z.array(ObjectifDistanceIA),
  synthese: z.string().describe("Trois phrases au plus : ce qui passe en e-learning, ce qui reste en synchrone ou en présentiel, et pourquoi"),
});
export type TranspositionIA = z.infer<typeof TranspositionIA>;

export const RecommandationIA = z.object({
  format: z.enum(FORMATS),
  raisons: z.array(z.string()).describe("Exactement trois lignes courtes"),
});
export type RecommandationIA = z.infer<typeof RecommandationIA>;

export type LigneTransposition = {
  id?: string;
  ordre: number;
  bloc: number;
  ligne: number;
  bloc_titre: string;
  sequence: LigneDeroule;
  objectif: string;
  bloom: string;
  decision: Decision;
  type_activite: string;
  activite: string;
  justification: string;
  duree_presentiel_min: number;
  duree_elearning_min: number;
  alerte: string;
  modifie_main: boolean;
};

/** Les équipements que seul un plateau ou un site peut offrir : alerte obligatoire. */
const EQUIPEMENT = /\b(machine|équipement|equipement|plateau technique|atelier technique|banc|imprimante 3d|robot|automate|outillage|EPI)\b/i;
export const demandeEquipement = (l: LigneDeroule) => EQUIPEMENT.test(`${l.methodes} ${l.ressources}`);

export const ALERTE_EQUIPEMENT = "Pratique sur équipement : à garder sur site employeur ou chez un partenaire.";
export const ALERTE_GROUPE = "La valeur de cette séquence vient du groupe : un module SCORM se suit seul, prévoir un temps synchrone.";

/**
 * Fusionne la proposition de l'IA avec les séquences du déroulé. Les lignes corrigées à la
 * main sont conservées telles quelles ; chaque séquence reçoit exactement une ligne.
 * Lève une erreur si l'IA a oublié une séquence ou en a inventé une.
 */
export function fusionnerTransposition(
  sequences: Sequence[],
  ia: LigneTranspositionIA[],
  existantes: LigneTransposition[] = [],
): LigneTransposition[] {
  const parOrdre = new Map(ia.map((l) => [l.ordre, l]));
  const inconnues = ia.filter((l) => !sequences.some((s) => s.ordre === l.ordre)).map((l) => l.ordre);
  if (inconnues.length) throw new Error(`Séquences inconnues dans la proposition : ${inconnues.join(", ")}.`);
  const manquantes = sequences.filter((s) => !parOrdre.has(s.ordre)).map((s) => s.ordre);
  if (manquantes.length) throw new Error(`Séquences oubliées par la proposition : ${manquantes.map((o) => `S${o}`).join(", ")}.`);
  return sequences.map((s) => {
    const main = existantes.find((e) => e.modifie_main && e.bloc === s.bloc && e.ligne === s.ligne && empreinte(e.sequence) === empreinte(s.sequence));
    if (main) return { ...main, ordre: s.ordre };
    const p = parOrdre.get(s.ordre)!;
    const alertes = [p.alerte.trim()];
    // Garde-fous : un équipement est toujours signalé ; une pratique sur équipement ne passe pas en e-learning.
    let decision = p.decision;
    if (demandeEquipement(s.sequence)) {
      if (!alertes.some((a) => /équipement|partenaire|site employeur/i.test(a))) alertes.push(ALERTE_EQUIPEMENT);
      if (decision === "elearning" && /manipul|pratique sur|prise en main/i.test(s.sequence.methodes)) decision = "non_transposable";
    }
    return {
      ordre: s.ordre,
      bloc: s.bloc,
      ligne: s.ligne,
      bloc_titre: s.bloc_titre,
      sequence: s.sequence,
      objectif: s.sequence.objectif_general,
      bloom: p.bloom,
      decision,
      type_activite: decision === "non_transposable" ? "presentiel" : p.type_activite,
      activite: p.activite.trim(),
      justification: p.justification.trim(),
      duree_presentiel_min: s.duree_presentiel_min,
      duree_elearning_min: decision === "elearning" ? Math.max(0, Math.round(p.duree_elearning_min)) : 0,
      alerte: alertes.filter(Boolean).join(" "),
      modifie_main: false,
    };
  });
}

export type Totaux = {
  presentiel_min: number;
  elearning_min: number;
  synchrone_min: number;
  presentiel_garde_min: number;
  ecart: null | { visee_min: number; ecart_min: number; message: string };
};

/** Totaux et écart avec la durée visée (plus de 20 % d'écart : signalé, jamais comblé). */
export function totaux(lignes: Pick<LigneTransposition, "decision" | "duree_presentiel_min" | "duree_elearning_min">[], dureeVisee: number | null): Totaux {
  const somme = (f: (l: (typeof lignes)[number]) => number) => lignes.reduce((n, l) => n + f(l), 0);
  const elearning = somme((l) => (l.decision === "elearning" ? l.duree_elearning_min : 0));
  const t: Totaux = {
    presentiel_min: somme((l) => l.duree_presentiel_min),
    elearning_min: elearning,
    synchrone_min: somme((l) => (l.decision === "synchrone" ? l.duree_presentiel_min : 0)),
    presentiel_garde_min: somme((l) => (l.decision === "presentiel" || l.decision === "non_transposable" ? l.duree_presentiel_min : 0)),
    ecart: null,
  };
  if (dureeVisee && dureeVisee > 0) {
    const ecart = elearning - dureeVisee;
    if (Math.abs(ecart) > dureeVisee * 0.2) {
      t.ecart = {
        visee_min: dureeVisee,
        ecart_min: ecart,
        message: ecart > 0
          ? `Le e-learning estimé (${duree(elearning)}) dépasse la durée visée (${duree(dureeVisee)}) : resserrer, ou revoir la durée visée.`
          : `Le e-learning estimé (${duree(elearning)}) est plus court que la durée visée (${duree(dureeVisee)}) : on ne remplit pas pour l’atteindre.`,
      };
    }
  }
  return t;
}

/** 95 → « 1 h 35 » ; 40 → « 40 min ». */
export function duree(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, "0")}` : `${h} h`;
}

/** Objectifs signalés : non atteignables seuls à distance. */
export function objectifsEnAlerte(o: ObjectifDistanceIA[]): ObjectifDistanceIA[] {
  return o.filter((x) => !x.atteignable_distance);
}

/** Les objectifs de la formation sont-ils repris mot pour mot ? */
export function objectifsIdentiques(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/**
 * Après un changement du déroulé : garde les lignes dont la séquence n'a pas changé (même
 * contenu), renumérotées à leur nouvelle place. Les autres séquences sont à retransposer.
 */
export function reprendreLignes(sequences: Sequence[], lignes: LigneTransposition[]): LigneTransposition[] {
  const restantes = [...lignes];
  const res: LigneTransposition[] = [];
  for (const s of sequences) {
    const i = restantes.findIndex((l) => empreinte(l.sequence) === empreinte(s.sequence));
    if (i < 0) continue;
    const [l] = restantes.splice(i, 1);
    res.push({ ...l, ordre: s.ordre, bloc: s.bloc, ligne: s.ligne, bloc_titre: s.bloc_titre });
  }
  return res;
}
