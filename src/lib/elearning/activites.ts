/**
 * Activités jouables du module e-learning (étape « Production ») : la forme structurée de
 * chaque écran, que le lecteur affiche. Fonctions pures, testées.
 *
 * Six familles livrées à cette étape (scénario à embranchements, cas à décisions avec dossier,
 * recherche d'erreurs, tri / ordre, QCM et texte à trous, production avec grille
 * d'auto-évaluation), plus un écran d'information pour les types d'activité qui arriveront
 * ensuite (zones à explorer, démonstration, média…).
 */
import * as z from "zod/v4";
import type { TypeActivite } from "./regles";

const feedback = (quoi = "ce choix") =>
  z.string().describe(`Feedback de ${quoi} : explique le raisonnement et la conséquence dans le métier (jamais « Bravo » ou « Mauvaise réponse » seuls)`);

const Choix = z.object({
  texte: z.string(),
  correct: z.boolean(),
  feedback: feedback(),
});

export const QcmIA = z.object({
  genre: z.literal("qcm"),
  questions: z.array(z.object({
    type: z.enum(["unique", "multiple"]),
    enonce: z.string(),
    choix: z.array(Choix).describe("De 3 à 5 choix ; distracteurs réalistes : les erreurs que commet vraiment ce public"),
    indice: z.string().describe("Indice donné après une première erreur, sans livrer la réponse"),
    explication: z.string().describe("Explication complète, donnée après la réponse juste ou le dernier essai"),
  })),
});

export const TrousIA = z.object({
  genre: z.literal("trous"),
  consigne: z.string(),
  texte: z.string().describe("Texte avec des trous notés [1], [2]… dans l'ordre"),
  trous: z.array(z.object({
    reponses: z.array(z.string()).describe("Réponses acceptées (variantes d'écriture comprises)"),
    indice: z.string(),
  })),
  explication: z.string(),
});

export const BranchesIA = z.object({
  genre: z.literal("branches"),
  depart: z.string().describe("Identifiant du premier nœud"),
  noeuds: z.array(z.object({
    id: z.string().describe("Identifiant court : n1, n2…"),
    situation: z.string().describe("Ce qui se passe ; le personnage parle ou agit"),
    choix: z.array(z.object({
      texte: z.string(),
      vers: z.string().describe("Identifiant d'un nœud ou d'une fin"),
      feedback: feedback(),
    })),
  })),
  fins: z.array(z.object({
    id: z.string().describe("Identifiant court : f1, f2…"),
    titre: z.string(),
    bilan: z.string().describe("Ce que ce chemin a produit, et ce qu'un expert aurait fait"),
    reussite: z.boolean(),
  })),
});

export const DecisionsIA = z.object({
  genre: z.literal("decisions"),
  dossier: z.array(z.object({
    titre: z.string().describe("Nom du document (courriel, extrait de cahier des charges, tableau…)"),
    contenu: z.string(),
  })).describe("Les documents que l'apprenant consulte pour décider"),
  etapes: z.array(z.object({
    situation: z.string(),
    question: z.string(),
    choix: z.array(Choix).describe("Un seul choix juste"),
    indice: z.string(),
  })),
});

export const ErreursIA = z.object({
  genre: z.literal("erreurs"),
  consigne: z.string(),
  document: z.string().describe("Titre du document à examiner"),
  segments: z.array(z.object({
    texte: z.string().describe("Un passage du document (une phrase ou une ligne)"),
    erreur: z.boolean(),
    explication: z.string().describe("Pour une erreur : ce qui ne va pas et ce qu'il faudrait écrire ; sinon chaîne vide"),
  })),
});

export const TriIA = z.object({
  genre: z.literal("tri"),
  mode: z.enum(["categories", "ordre"]),
  consigne: z.string(),
  categories: z.array(z.string()).describe("Catégories (mode categories) ; vide en mode ordre"),
  elements: z.array(z.object({
    texte: z.string(),
    categorie: z.string().describe("Catégorie juste (mode categories), sinon chaîne vide"),
    rang: z.number().int().describe("Position juste à partir de 1 (mode ordre), sinon 0"),
    explication: z.string(),
  })),
});

export const ProductionIA = z.object({
  genre: z.literal("production"),
  consigne: z.string(),
  modele: z.string().describe("Le modèle à compléter (trame, tableau en texte, plan) que l'apprenant garde"),
  grille: z.array(z.object({
    critere: z.string(),
    indicateur: z.string().describe("À quoi on reconnaît que le critère est atteint"),
  })).describe("Grille d'auto-évaluation : 3 à 6 critères"),
  exemple_expert: z.string().describe("Une réponse d'expert commentée, montrée après la production"),
});

export const InformationIA = z.object({
  genre: z.literal("information"),
  points_cles: z.array(z.string()),
  a_retenir: z.string(),
});

export const ActiviteIA = z.discriminatedUnion("genre", [QcmIA, TrousIA, BranchesIA, DecisionsIA, ErreursIA, TriIA, ProductionIA, InformationIA]);
export type Activite = z.infer<typeof ActiviteIA>;
export type Genre = Activite["genre"];

export const ProductionModuleIA = z.object({
  ecrans: z.array(z.object({
    ordre: z.number().int().describe("Numéro de l'écran dans le module (E1 = 1…)"),
    activite: ActiviteIA,
  })),
});

export const LIBELLES_GENRE: Record<Genre, string> = {
  qcm: "QCM",
  trous: "Texte à trous",
  branches: "Scénario à embranchements",
  decisions: "Cas à décisions avec dossier",
  erreurs: "Recherche d’erreurs",
  tri: "Tri et classement",
  production: "Production et auto-évaluation",
  information: "Écran d’information",
};

/** Formes jouables possibles pour chaque type d'activité du storyboard (la première est la forme attendue). */
export const GENRES_POSSIBLES: Record<TypeActivite, readonly Genre[]> = {
  situation_pari: ["qcm"],
  apport_explorable: ["information", "qcm"],
  demonstration_a_refaire: ["information", "tri"],
  enquete_dossier: ["decisions"],
  cas_decisions: ["decisions"],
  scenario_embranchements: ["branches"],
  recherche_erreurs: ["erreurs"],
  tri_classement: ["tri"],
  zones_explorer: ["information"],
  curseur_estimation: ["qcm"],
  production_autoevaluation: ["production"],
  qcm: ["qcm", "trous"],
  recul_synthese: ["production"],
  media: ["information"],
  points_de_vue_experts: ["information", "qcm"],
  positionnement: ["qcm", "trous"],
  classe_virtuelle: ["information"],
  forum: ["information"],
  presentiel: ["information"],
};

/** Activités qui donnent un score (la production est auto-évaluée, l'information ne se note pas). */
export const estNotee = (g: Genre) => g !== "production" && g !== "information";

/* ------------------------------------------------------------------ vérifications */

export const compterTrous = (texte: string) => (texte.match(/\[(\d+)\]/g) ?? []).length;

/** Nœuds atteignables depuis le départ, et ceux d'où aucune fin n'est atteignable. */
export function grapheBranches(a: z.infer<typeof BranchesIA>) {
  const noeuds = new Map(a.noeuds.map((n) => [n.id, n]));
  const fins = new Set(a.fins.map((f) => f.id));
  const atteints = new Set<string>();
  const pile = noeuds.has(a.depart) ? [a.depart] : [];
  while (pile.length) {
    const id = pile.pop()!;
    if (atteints.has(id)) continue;
    atteints.add(id);
    for (const c of noeuds.get(id)?.choix ?? []) if (noeuds.has(c.vers)) pile.push(c.vers);
  }
  // Nœuds d'où l'on peut atteindre une fin (point fixe)
  const sortie = new Set<string>();
  let change = true;
  while (change) {
    change = false;
    for (const n of a.noeuds) {
      if (sortie.has(n.id)) continue;
      if (n.choix.some((c) => fins.has(c.vers) || sortie.has(c.vers))) { sortie.add(n.id); change = true; }
    }
  }
  const finsAtteintes = new Set(a.noeuds.filter((n) => atteints.has(n.id)).flatMap((n) => n.choix.map((c) => c.vers)).filter((v) => fins.has(v)));
  return {
    inconnus: [...new Set(a.noeuds.flatMap((n) => n.choix.map((c) => c.vers)).filter((v) => !noeuds.has(v) && !fins.has(v)))],
    inatteignables: a.noeuds.filter((n) => !atteints.has(n.id)).map((n) => n.id),
    impasses: a.noeuds.filter((n) => atteints.has(n.id) && !sortie.has(n.id)).map((n) => n.id),
    finsAtteintes: [...finsAtteintes],
  };
}

/**
 * Problèmes d'une activité, en français, pour l'équipe. Vides : l'activité est jouable et
 * chaque réponse a son feedback. Les contrôles qualité (étape 6) les rendront bloquants.
 */
export function problemesActivite(a: Activite): string[] {
  const p: string[] = [];
  const sansFeedback = (choix: { feedback: string }[]) => choix.some((c) => !c.feedback.trim());
  switch (a.genre) {
    case "qcm":
      if (!a.questions.length) p.push("Aucune question.");
      a.questions.forEach((q, i) => {
        const n = q.choix.filter((c) => c.correct).length;
        if (q.choix.length < 2) p.push(`Question ${i + 1} : moins de deux choix.`);
        if (q.type === "unique" && n !== 1) p.push(`Question ${i + 1} : il faut exactement une bonne réponse.`);
        if (q.type === "multiple" && n < 1) p.push(`Question ${i + 1} : aucune bonne réponse.`);
        if (sansFeedback(q.choix)) p.push(`Question ${i + 1} : un choix n’a pas de feedback.`);
      });
      break;
    case "trous":
      if (compterTrous(a.texte) !== a.trous.length) p.push(`Le texte compte ${compterTrous(a.texte)} trou(s) pour ${a.trous.length} réponse(s) attendue(s).`);
      if (a.trous.some((t) => !t.reponses.some((r) => r.trim()))) p.push("Un trou n’a aucune réponse acceptée.");
      break;
    case "branches": {
      const g = grapheBranches(a);
      if (!a.noeuds.some((n) => n.id === a.depart)) p.push("Le nœud de départ n’existe pas.");
      if (g.inconnus.length) p.push(`Choix qui mènent nulle part : ${g.inconnus.join(", ")}.`);
      if (g.inatteignables.length) p.push(`Nœuds jamais atteints : ${g.inatteignables.join(", ")}.`);
      if (g.impasses.length) p.push(`Impasses (aucune fin atteignable) : ${g.impasses.join(", ")}.`);
      if (a.noeuds.some((n) => !n.choix.length)) p.push("Un nœud n’a aucun choix.");
      if (!a.fins.some((f) => f.reussite && g.finsAtteintes.includes(f.id))) p.push("Aucune fin réussie n’est atteignable.");
      if (a.noeuds.some((n) => sansFeedback(n.choix))) p.push("Un choix n’a pas de feedback.");
      break;
    }
    case "decisions":
      if (!a.dossier.length) p.push("Le dossier est vide.");
      if (!a.etapes.length) p.push("Aucune décision.");
      a.etapes.forEach((e, i) => {
        if (e.choix.filter((c) => c.correct).length !== 1) p.push(`Décision ${i + 1} : il faut exactement un choix juste.`);
        if (sansFeedback(e.choix)) p.push(`Décision ${i + 1} : un choix n’a pas de feedback.`);
      });
      break;
    case "erreurs":
      if (!a.segments.some((s) => s.erreur)) p.push("Le document ne contient aucune erreur à trouver.");
      if (a.segments.some((s) => s.erreur && !s.explication.trim())) p.push("Une erreur n’a pas d’explication.");
      break;
    case "tri":
      if (a.elements.length < 2) p.push("Moins de deux éléments à trier.");
      if (a.mode === "categories") {
        if (a.categories.length < 2) p.push("Moins de deux catégories.");
        const inconnues = a.elements.filter((e) => !a.categories.includes(e.categorie));
        if (inconnues.length) p.push(`Éléments sans catégorie valide : ${inconnues.map((e) => `« ${e.texte} »`).join(", ")}.`);
      } else {
        const rangs = a.elements.map((e) => e.rang).sort((x, y) => x - y);
        if (rangs.some((r, i) => r !== i + 1)) p.push("Les rangs ne forment pas une suite 1, 2, 3…");
      }
      break;
    case "production":
      if (!a.consigne.trim()) p.push("Consigne vide.");
      if (a.grille.length < 2) p.push("La grille d’auto-évaluation a moins de deux critères.");
      if (!a.exemple_expert.trim()) p.push("Pas d’exemple d’expert.");
      break;
    case "information":
      if (!a.points_cles.length && !a.a_retenir.trim()) p.push("Écran sans contenu à retenir.");
      break;
  }
  return p;
}

/** Résumé court d'une activité pour les listes (« 3 questions », « 6 nœuds, 3 fins »…). */
export function resumeActivite(a: Activite): string {
  switch (a.genre) {
    case "qcm": return `${a.questions.length} question(s)`;
    case "trous": return `${a.trous.length} trou(s)`;
    case "branches": return `${a.noeuds.length} situation(s), ${a.fins.length} fin(s)`;
    case "decisions": return `${a.dossier.length} document(s), ${a.etapes.length} décision(s)`;
    case "erreurs": return `${a.segments.filter((s) => s.erreur).length} erreur(s) sur ${a.segments.length} passage(s)`;
    case "tri": return a.mode === "ordre" ? `${a.elements.length} éléments à ordonner` : `${a.elements.length} éléments, ${a.categories.length} catégories`;
    case "production": return `${a.grille.length} critère(s) d’auto-évaluation`;
    case "information": return `${a.points_cles.length} point(s) clé(s)`;
  }
}

/* ------------------------------------------------------------------ sortie de l'IA */

/** Forme attendue pour un écran, d'après son type d'activité du storyboard. */
export const genresPour = (type: string): readonly Genre[] => GENRES_POSSIBLES[type as TypeActivite] ?? ["information"];

/**
 * Garde, pour les écrans d'un module, les activités rendues par l'IA : un écran connu, une
 * seule fois, et jamais un écran dont l'activité a été corrigée à la main. Une forme qui ne
 * correspond pas au type prévu est gardée mais signalée (`hors_type`).
 */
export function retenirActivites(
  ecrans: { ordre: number; type_activite: string; activite_modifiee: boolean }[],
  sortie: { ordre: number; activite: Activite }[],
): { retenues: { ordre: number; activite: Activite }[]; manquants: number[]; hors_type: number[] } {
  const parOrdre = new Map(ecrans.map((e) => [e.ordre, e]));
  const vus = new Set<number>();
  const retenues: { ordre: number; activite: Activite }[] = [];
  const hors_type: number[] = [];
  for (const s of sortie) {
    const e = parOrdre.get(s.ordre);
    if (!e || vus.has(s.ordre) || e.activite_modifiee) continue;
    vus.add(s.ordre);
    retenues.push(s);
    if (!genresPour(e.type_activite).includes(s.activite.genre)) hors_type.push(s.ordre);
  }
  const manquants = ecrans.filter((e) => !e.activite_modifiee && !vus.has(e.ordre)).map((e) => e.ordre);
  return { retenues, manquants, hors_type };
}
