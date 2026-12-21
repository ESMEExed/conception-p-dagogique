/**
 * Storyboard e-learning (étape 3) : scénario d'ensemble, écrans, durées calculées, tableau de
 * couverture des objectifs et contrôles. Fonctions pures, testées.
 *
 * Le storyboard s'écrit en deux temps : un scénario (fil rouge, modules de 10 à 20 minutes,
 * plan d'évaluation), puis les écrans, module par module. Chaque écran est rattaché à une
 * séquence du déroulé et à un objectif de la fiche.
 */
import * as z from "zod/v4";
import { TYPES_ACTIVITE, duree, type LigneTransposition, type ObjectifDistanceIA, type TypeActivite } from "./regles";

/* ------------------------------------------------------------------ vocabulaire */

/**
 * Le mouvement d'un module, plan classique : objectifs, cours, vérification, synthèse.
 * Les autres valeurs restent lisibles pour les storyboards écrits avant ce plan.
 */
export const MOUVEMENTS = ["objectifs", "cours", "verification", "synthese", "accroche", "premiere_tentative", "eclairage", "entrainement_guide", "mise_en_situation", "recul_transfert"] as const;
export type Mouvement = (typeof MOUVEMENTS)[number];
export const LIBELLES_MOUVEMENT: Record<Mouvement, string> = {
  objectifs: "Objectifs du module",
  cours: "Cours",
  verification: "Vérification",
  synthese: "Synthèse",
  accroche: "Accroche",
  premiere_tentative: "Première tentative",
  eclairage: "Éclairage",
  entrainement_guide: "Entraînement guidé",
  mise_en_situation: "Mise en situation",
  recul_transfert: "Recul et transfert",
};

export const EVALUATIONS = ["aucune", "positionnement", "formative", "finale"] as const;
export type Evaluation = (typeof EVALUATIONS)[number];
export const LIBELLES_EVALUATION: Record<Evaluation, string> = {
  aucune: "Pas d’évaluation",
  positionnement: "Positionnement",
  formative: "Évaluation formative",
  finale: "Évaluation finale",
};

/** Activités qui terminent un module : la synthèse (ou, dans les anciens storyboards, une production ou une décision). */
const FINS_DE_MODULE: readonly TypeActivite[] = ["synthese_a_retenir", "production_autoevaluation", "recul_synthese", "cas_decisions", "scenario_embranchements"];

/**
 * Temps d'activité par écran, en minutes, en plus de la lecture : manipuler, réfléchir, choisir.
 * Repères prudents, ajustables ensuite écran par écran (durée des médias en plus).
 */
export const TEMPS_ACTIVITE: Record<TypeActivite, number> = {
  objectifs_module: 0.5,
  cours: 1,
  synthese_a_retenir: 1,
  situation_pari: 1.5,
  apport_explorable: 1,
  demonstration_a_refaire: 4,
  enquete_dossier: 5,
  cas_decisions: 4,
  scenario_embranchements: 5,
  recherche_erreurs: 3,
  tri_classement: 2,
  zones_explorer: 2,
  curseur_estimation: 1,
  production_autoevaluation: 8,
  qcm: 2,
  recul_synthese: 3,
  media: 1,
  points_de_vue_experts: 3,
  positionnement: 3,
  classe_virtuelle: 0,
  forum: 0,
  presentiel: 0,
};

/* ------------------------------------------------------------------ sorties de l'IA */

export const ModuleScenarioIA = z.object({
  titre: z.string(),
  objectif_operationnel: z.string().describe("Un seul objectif opérationnel : ce que l’apprenant saura faire à la fin du module"),
  objectifs: z.array(z.number().int()).describe("Numéros des objectifs pédagogiques de la fiche travaillés dans ce module (1, 2…)"),
  sequences: z.array(z.number().int()).describe("Numéros des séquences du déroulé couvertes (S1 = 1…), uniquement des séquences décidées « elearning »"),
  duree_visee_min: z.number().int().min(5).max(30).describe("Entre 10 et 20 minutes"),
  rappel_actif: z.string().describe("Chaîne vide (plan classique : pas d’écran de rappel)"),
  production: z.string().describe("Ce que l’apprenant garde à la fin du module : la synthèse « À retenir » (préciser son contenu en une phrase)"),
  intention: z.string().describe("Le déroulé du module en deux ou trois phrases, du point de vue de l’apprenant"),
});
export type ModuleScenarioIA = z.infer<typeof ModuleScenarioIA>;

export const ScenarioIA = z.object({
  fil_rouge: z.object({
    titre: z.string(),
    situation: z.string().describe("Fil conducteur du parcours : en deux phrases, à qui il s’adresse et ce qu’il permet de faire dans le métier. Pas d’entreprise ni de personnage inventés."),
  }),
  modules: z.array(ModuleScenarioIA),
  evaluation: z.object({
    positionnement: z.string().describe("Positionnement initial prévu, ou chaîne vide"),
    finale: z.string().describe("Évaluation finale : ce qu’elle mesure, au niveau annoncé par les objectifs"),
  }),
  ancrage: z.string().describe("Rappels espacés proposés après le module (J+3, J+10, J+30), en une ou deux phrases"),
});
export type ScenarioIA = z.infer<typeof ScenarioIA>;

export const EcranIA = z.object({
  sequence: z.number().int().describe("Numéro de la séquence du déroulé (S1 = 1…)"),
  objectif: z.number().int().describe("Numéro de l’objectif pédagogique de la fiche (1, 2…)"),
  mouvement: z.enum(MOUVEMENTS),
  titre: z.string(),
  intention: z.string().describe("Ce que l’écran fait faire à l’apprenant, et pourquoi, en une phrase"),
  type_activite: z.enum(TYPES_ACTIVITE),
  contenu: z.string().describe("Ce que voit l’apprenant. Écran de cours : le texte complet du cours, 150 à 250 mots, avec un exemple concret. Autres écrans : situation, consigne, éléments affichés, environ 80 mots."),
  reponses: z.string().describe("Choix ou réponses attendues avec distracteurs réalistes, et pour chacun ce que le feedback explique (raisonnement et conséquence). Chaîne vide si l’écran ne demande pas de réponse."),
  evaluation: z.enum(EVALUATIONS),
  medias: z.string().describe("Média prévu et son alternative textuelle ; chaîne vide sinon. Un schéma (étapes, cycle, comparaison, hiérarchie ou notion centrale) est dessiné automatiquement : nomme sa forme et ses éléments. Pas de photo. Ne jamais prétendre qu’une vidéo existe."),
  duree_media_min: z.number().min(0).max(30).describe("Durée du média à regarder ou écouter, 0 sinon"),
  branchements: z.string().describe("Où mène chaque choix (scénario à embranchements), sinon chaîne vide"),
  sources: z.array(z.string()).describe("Sources des faits cités (texte, norme, étude) ; vide si aucun fait à sourcer"),
  a_verifier: z.array(z.string()).describe("Points à faire vérifier par une personne (chiffre, norme, pratique incertaine)"),
});
export type EcranIA = z.infer<typeof EcranIA>;

export const EcransModuleIA = z.object({ ecrans: z.array(EcranIA) });

/* ------------------------------------------------------------------ données enregistrées */

export type ModuleStoryboard = ModuleScenarioIA;

export type Storyboard = {
  fil_rouge?: { titre: string; situation: string };
  modules?: ModuleStoryboard[];
  evaluation?: { positionnement: string; finale: string };
  ancrage?: string;
  /** Rédaction en cours : identifiant du lancement, et nombre de modules dont les écrans sont écrits. */
  lancement?: string;
  ecrits?: number;
  modele?: string;
};

/** Point à vérifier, levé par une personne (jamais par l'IA). */
export type PointAVerifier = { texte: string; leve_par?: string; leve_le?: string };

export type ContenuEcran = Omit<EcranIA, "a_verifier">;

export type Ecran = {
  id: string;
  module: number;
  ordre: number;
  contenu: ContenuEcran;
  a_verifier: PointAVerifier[];
  modifie_main: boolean;
};

/* ------------------------------------------------------------------ fusion et garde-fous */

export class ErreurStoryboard extends Error {}

/** Séquences qui passent en e-learning (décision de la transposition validée). */
export const sequencesElearning = (lignes: Pick<LigneTransposition, "ordre" | "decision">[]) =>
  lignes.filter((l) => l.decision === "elearning").map((l) => l.ordre);

/**
 * Vérifie le scénario rendu par l'IA : séquences et objectifs existants, chaque séquence
 * e-learning confiée à un module, au moins un module. Lève une erreur sinon.
 */
export function verifierScenario(s: ScenarioIA, lignes: Pick<LigneTransposition, "ordre" | "decision">[], nbObjectifs: number, o: { souple?: boolean } = {}): ScenarioIA {
  if (!s.modules.length) throw new ErreurStoryboard("Le scénario ne contient aucun module.");
  const elearning = new Set(sequencesElearning(lignes));
  const connues = new Set(lignes.map((l) => l.ordre));
  if (o.souple) {
    // Mode simple : on corrige au lieu d'échouer (séquences inconnues retirées, objectifs bornés).
    const premiere = [...elearning][0] ?? lignes[0]?.ordre ?? 1;
    s = {
      ...s,
      modules: s.modules.map((m) => {
        const seq = m.sequences.filter((x) => connues.has(x));
        return { ...m, sequences: seq.length ? seq : [premiere], objectifs: m.objectifs.filter((x) => x >= 1 && x <= nbObjectifs) };
      }),
    };
  }
  const inconnues = s.modules.flatMap((m) => m.sequences).filter((o) => !connues.has(o));
  if (inconnues.length) throw new ErreurStoryboard(`Séquences inconnues dans le scénario : ${[...new Set(inconnues)].map((o) => `S${o}`).join(", ")}.`);
  const objectifsInconnus = s.modules.flatMap((m) => m.objectifs).filter((o) => o < 1 || o > nbObjectifs);
  if (objectifsInconnus.length) throw new ErreurStoryboard(`Objectifs inconnus dans le scénario : ${[...new Set(objectifsInconnus)].join(", ")}.`);
  const couvertes = new Set(s.modules.flatMap((m) => m.sequences));
  const oubliees = [...elearning].filter((x) => !couvertes.has(x));
  if (oubliees.length && !o.souple) throw new ErreurStoryboard(`Séquences e-learning sans module : ${oubliees.map((o) => `S${o}`).join(", ")}.`);
  return {
    ...s,
    modules: s.modules.map((m) => ({ ...m, sequences: [...new Set(m.sequences)].sort((a, b) => a - b), objectifs: [...new Set(m.objectifs)].sort((a, b) => a - b) })),
  };
}

/** Vérifie les écrans d'un module : séquences et objectifs existants, au moins un écran. */
export function verifierEcrans(ecrans: EcranIA[], lignes: Pick<LigneTransposition, "ordre">[], nbObjectifs: number, o: { souple?: boolean; sequenceParDefaut?: number } = {}): EcranIA[] {
  if (!ecrans.length) throw new ErreurStoryboard("Le module ne contient aucun écran.");
  const connues = new Set(lignes.map((l) => l.ordre));
  if (o.souple) {
    // Mode simple : un écran rattaché à une séquence ou un objectif inconnus est rattaché au chapitre.
    const defaut = o.sequenceParDefaut ?? lignes[0]?.ordre ?? 1;
    ecrans = ecrans.map((e) => ({
      ...e,
      sequence: connues.has(e.sequence) ? e.sequence : defaut,
      objectif: e.objectif >= 1 && e.objectif <= nbObjectifs ? e.objectif : Math.min(Math.max(1, e.objectif), Math.max(1, nbObjectifs)),
    }));
  }
  const inconnues = ecrans.filter((e) => !connues.has(e.sequence)).map((e) => `S${e.sequence}`);
  if (inconnues.length) throw new ErreurStoryboard(`Écrans rattachés à des séquences inconnues : ${[...new Set(inconnues)].join(", ")}.`);
  const objectifs = ecrans.filter((e) => e.objectif < 1 || e.objectif > nbObjectifs).map((e) => e.objectif);
  if (objectifs.length) throw new ErreurStoryboard(`Écrans rattachés à des objectifs inconnus : ${[...new Set(objectifs)].join(", ")}.`);
  return ecrans.map((e) => ({
    ...e,
    sources: e.sources.map((x) => x.trim()).filter(Boolean),
    a_verifier: e.a_verifier.map((x) => x.trim()).filter(Boolean),
  }));
}

/** Les lignes à écrire pour un module (contenu + points à vérifier séparés). */
export function lignesEcrans(module: number, ecrans: EcranIA[]): { module: number; ordre: number; contenu: ContenuEcran; a_verifier: PointAVerifier[] }[] {
  return ecrans.map(({ a_verifier, ...contenu }, i) => ({ module, ordre: i + 1, contenu, a_verifier: a_verifier.map((texte) => ({ texte })) }));
}

/* ------------------------------------------------------------------ durées */

export const compterMots = (t: string) => (t.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;

/**
 * Durée d'un écran, en minutes : lecture (contenu et feedbacks, à la vitesse réglée), temps de
 * l'activité, et durée du média. Calculée, jamais recopiée des heures du présentiel.
 */
export function dureeEcran(c: Pick<ContenuEcran, "contenu" | "reponses" | "type_activite" | "duree_media_min">, motsParMinute: number): number {
  const lecture = (compterMots(c.contenu) + compterMots(c.reponses)) / Math.max(motsParMinute, 1);
  return lecture + (TEMPS_ACTIVITE[c.type_activite] ?? 1) + Math.max(0, c.duree_media_min || 0);
}

export type DureesStoryboard = { parModule: Map<number, number>; total: number };

export function durees(ecrans: Pick<Ecran, "module" | "contenu">[], motsParMinute: number): DureesStoryboard {
  const parModule = new Map<number, number>();
  for (const e of ecrans) parModule.set(e.module, (parModule.get(e.module) ?? 0) + dureeEcran(e.contenu, motsParMinute));
  return { parModule, total: [...parModule.values()].reduce((a, b) => a + b, 0) };
}

/* ------------------------------------------------------------------ couverture et contrôles */

export type LigneCouverture = {
  numero: number;
  objectif: string;
  distance: boolean;
  temps_synchrone: string;
  ecrans: string[];
  positionnement: number;
  formative: number;
  finale: number;
  travaille: boolean;
  evalue: boolean;
};

export const identifiantEcran = (e: Pick<Ecran, "module" | "ordre">) => `M${e.module}-E${e.ordre}`;

/** Tableau de couverture : chaque objectif, les écrans qui le travaillent et ceux qui l'évaluent. */
export function couverture(objectifs: readonly string[], ecrans: Pick<Ecran, "module" | "ordre" | "contenu">[], bilan: ObjectifDistanceIA[] = []): LigneCouverture[] {
  return objectifs.map((objectif, i) => {
    const numero = i + 1;
    const lies = ecrans.filter((e) => e.contenu.objectif === numero);
    const compte = (ev: Evaluation) => lies.filter((e) => e.contenu.evaluation === ev).length;
    const b = bilan.find((x) => x.numero === numero);
    const formative = compte("formative");
    const finale = compte("finale");
    return {
      numero, objectif,
      distance: b ? b.atteignable_distance : true,
      temps_synchrone: b?.temps_synchrone ?? "",
      ecrans: lies.map(identifiantEcran),
      positionnement: compte("positionnement"),
      formative, finale,
      travaille: lies.length > 0,
      evalue: formative + finale > 0,
    };
  });
}

export type Controle = { niveau: "bloquant" | "avertissement"; message: string; ecran?: string };

/**
 * Contrôles du storyboard. Les points bloquants empêchent la validation ; les avertissements
 * sont à lire (durée d'un module, activités répétées, fin de module, points à vérifier).
 */
export function controlesStoryboard(args: {
  objectifs: readonly string[];
  bilan?: ObjectifDistanceIA[];
  lignes: Pick<LigneTransposition, "ordre" | "decision">[];
  modules: ModuleStoryboard[];
  ecrans: Ecran[];
  motsParMinute: number;
  dureeVisee: number | null;
}): Controle[] {
  const res: Controle[] = [];
  const { ecrans, modules } = args;
  if (!modules.length || !ecrans.length) return [{ niveau: "bloquant", message: "Le storyboard n’a pas encore d’écrans." }];

  // Chaque séquence e-learning a au moins un écran
  const avecEcran = new Set(ecrans.map((e) => e.contenu.sequence));
  for (const o of sequencesElearning(args.lignes)) {
    if (!avecEcran.has(o)) res.push({ niveau: "bloquant", message: `La séquence S${o}, décidée en e-learning, n’a aucun écran.` });
  }
  // Chaque objectif atteignable à distance est travaillé et évalué
  for (const c of couverture(args.objectifs, ecrans, args.bilan)) {
    if (!c.distance) continue;
    if (!c.travaille) res.push({ niveau: "bloquant", message: `L’objectif ${c.numero} n’est travaillé par aucun écran.` });
    else if (!c.evalue) res.push({ niveau: "bloquant", message: `L’objectif ${c.numero} n’est évalué par aucun écran (formative ou finale).` });
  }
  // Écrans complets
  for (const e of ecrans) {
    const id = identifiantEcran(e);
    if (!e.contenu.contenu.trim()) res.push({ niveau: "bloquant", message: `${id} : contenu vide.`, ecran: id });
    if (!e.contenu.intention.trim()) res.push({ niveau: "bloquant", message: `${id} : intention pédagogique vide.`, ecran: id });
    if (e.contenu.evaluation !== "aucune" && !e.contenu.reponses.trim()) res.push({ niveau: "bloquant", message: `${id} : une évaluation sans réponses ni feedbacks. Décrivez les réponses attendues et leurs feedbacks, ou passez l’écran en « Pas d’évaluation » s’il n’évalue rien.`, ecran: id });
    const mots = compterMots(e.contenu.contenu);
    if (e.contenu.type_activite === "cours") {
      if (mots > 300) res.push({ niveau: "avertissement", message: `${id} : ${mots} mots pour un écran de cours (150 à 250 attendus) : le couper en deux écrans.`, ecran: id });
      else if (mots < 100) res.push({ niveau: "avertissement", message: `${id} : ${mots} mots seulement pour un écran de cours (150 à 250 attendus).`, ecran: id });
    } else if (mots > 130) res.push({ niveau: "avertissement", message: `${id} : ${mots} mots à l’écran (environ 80 attendus).`, ecran: id });
    if (!args.lignes.some((l) => l.ordre === e.contenu.sequence && l.decision === "elearning")) {
      res.push({ niveau: "avertissement", message: `${id} : rattaché à S${e.contenu.sequence}, qui n’est pas décidée en e-learning.`, ecran: id });
    }
  }
  const ouverts = ecrans.reduce((n, e) => n + e.a_verifier.filter((p) => !p.leve_le).length, 0);
  if (ouverts) res.push({ niveau: "avertissement", message: `${ouverts} point(s) « à vérifier » encore ouverts (à lever avant l’export).` });

  // Modules : durée, enchaînement, fin, rappel
  const d = durees(ecrans, args.motsParMinute);
  modules.forEach((m, i) => {
    const n = i + 1;
    const ecr = ecrans.filter((e) => e.module === n).sort((a, b) => a.ordre - b.ordre);
    if (!ecr.length) { res.push({ niveau: "bloquant", message: `Le module ${n} n’a aucun écran.` }); return; }
    const min = d.parModule.get(n) ?? 0;
    if (min < 10 || min > 20) res.push({ niveau: "avertissement", message: `Module ${n} : ${duree(min)} (10 à 20 minutes attendues).` });
    // Le cours vient avant les exercices notés (un positionnement annoncé reste possible avant)
    const premierCours = ecr.findIndex((e) => e.contenu.type_activite === "cours");
    if (premierCours < 0) res.push({ niveau: "avertissement", message: `Module ${n} : aucun écran de cours (type « Partie de cours »).` });
    else {
      const avant = ecr.slice(0, premierCours).filter((e) => e.contenu.evaluation === "formative" || e.contenu.evaluation === "finale");
      if (avant.length) res.push({ niveau: "avertissement", message: `Module ${n} : exercice noté avant le cours (${avant.map(identifiantEcran).join(", ")}) : on n’interroge pas sur ce qui n’a pas encore été expliqué.` });
    }
    for (let k = 2; k < ecr.length; k++) {
      const t = ecr[k].contenu.type_activite;
      if (t !== "cours" && t === ecr[k - 1].contenu.type_activite && t === ecr[k - 2].contenu.type_activite) {
        res.push({ niveau: "avertissement", message: `Module ${n} : trois écrans de suite du même type d’activité (${identifiantEcran(ecr[k - 2])} à ${identifiantEcran(ecr[k])}).` });
      }
    }
    if (premierCours >= 0 && !ecr.slice(premierCours).some((e) => e.contenu.evaluation === "formative" || e.contenu.evaluation === "finale")) {
      res.push({ niveau: "avertissement", message: `Module ${n} : aucune question de vérification après le cours.` });
    }
    if (!FINS_DE_MODULE.includes(ecr[ecr.length - 1].contenu.type_activite)) {
      res.push({ niveau: "avertissement", message: `Module ${n} : ne se termine pas par une synthèse « À retenir ».` });
    }
  });
  if (args.dureeVisee && Math.abs(d.total - args.dureeVisee) > args.dureeVisee * 0.2) {
    res.push({
      niveau: "avertissement",
      message: d.total > args.dureeVisee
        ? `Durée calculée (${duree(d.total)}) au-dessus de la durée visée (${duree(args.dureeVisee)}) : resserrer, ou revoir la durée visée.`
        : `Durée calculée (${duree(d.total)}) sous la durée visée (${duree(args.dureeVisee)}) : on ne remplit pas pour l’atteindre.`,
    });
  }
  return res;
}

export const bloquants = (c: Controle[]) => c.filter((x) => x.niveau === "bloquant");
