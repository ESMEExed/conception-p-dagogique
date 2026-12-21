/**
 * Activités jouables du module e-learning (étape « Production ») : la forme structurée de
 * chaque écran, que le lecteur affiche. Fonctions pures, testées.
 *
 * Familles : scénario à embranchements, cas à décisions avec dossier, recherche d'erreurs,
 * tri / ordre, QCM et texte à trous, production avec grille d'auto-évaluation, zones à
 * explorer, curseur d'estimation, démonstration puis à refaire, question de recul avec carte
 * de synthèse et plan d'action, média (audio ou vidéo avec sous-titres et transcription), un
 * écran d'information, et la partie de cours (texte structuré, exemple, à retenir, schéma dessiné).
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

/** Formes de schéma que le lecteur dessine (HTML et CSS, aux couleurs ESME, sans image). */
export const FORMES_SCHEMA = ["etapes", "cycle", "comparaison", "hierarchie", "central"] as const;
export type FormeSchema = (typeof FORMES_SCHEMA)[number];
export const LIBELLES_FORME_SCHEMA: Record<FormeSchema, string> = {
  etapes: "Étapes d’un processus",
  cycle: "Cycle",
  comparaison: "Comparaison en colonnes",
  hierarchie: "Hiérarchie",
  central: "Notion centrale et ses branches",
};

export const SchemaIA = z.object({
  forme: z.enum(FORMES_SCHEMA).describe(
    "etapes : processus dans l'ordre ; cycle : étapes qui reviennent au début ; comparaison : 2 ou 3 colonnes ; " +
    "hierarchie : le premier élément est la racine, les autres en dessous ; central : le premier élément est la notion centrale, les autres ses branches",
  ),
  titre: z.string().describe("Titre du schéma"),
  items: z.array(z.object({
    libelle: z.string().describe("Six mots au plus"),
    detail: z.string().describe("Vingt mots au plus ; chaîne vide si inutile"),
    groupe: z.string().describe("comparaison : nom de la colonne ; hierarchie : libellé exact du parent (vide pour la racine et ses enfants directs) ; sinon chaîne vide"),
  })).describe("3 à 8 éléments"),
  alternative: z.string().describe("Ce que montre le schéma, en une ou deux phrases, pour qui ne le voit pas"),
});
export type Schema = z.infer<typeof SchemaIA>;

export const CoursIA = z.object({
  genre: z.literal("cours"),
  introduction: z.string().describe("Une ou deux phrases qui disent à quoi sert ce qui suit dans le métier"),
  sections: z.array(z.object({
    intertitre: z.string(),
    texte: z.string().describe("Le contenu du cours, en paragraphes courts (un paragraphe par ligne)"),
  })).describe("2 à 4 parties"),
  exemple: z.string().describe("Un exemple concret du métier qui illustre la notion ; chaîne vide si aucun"),
  a_retenir: z.string().describe("La phrase à retenir"),
  schemas: z.array(SchemaIA).describe("0 ou 1 schéma qui résume la notion, dessiné automatiquement"),
});

const QuestionIA = z.object({
  type: z.enum(["unique", "multiple"]),
  enonce: z.string(),
  choix: z.array(Choix),
  indice: z.string(),
  explication: z.string(),
});

export const ZonesIA = z.object({
  genre: z.literal("zones"),
  consigne: z.string(),
  schema: z.string().describe("Titre du schéma, de l'objet ou du document exploré (décrit en mots : aucune image n'est produite)"),
  zones: z.array(z.object({
    libelle: z.string().describe("Nom court de la zone (un composant, une étape, une partie du document)"),
    detail: z.string().describe("Ce que l'apprenant découvre en ouvrant la zone : rôle, point de vigilance, erreur fréquente"),
  })).describe("3 à 7 zones à ouvrir"),
  questions: z.array(QuestionIA).describe("0 à 2 questions posées une fois toutes les zones ouvertes ; vide si l'écran n'est pas noté"),
});

export const CurseurIA = z.object({
  genre: z.literal("curseur"),
  question: z.string().describe("La grandeur à estimer, dans une situation du métier"),
  min: z.number(),
  max: z.number(),
  pas: z.number().describe("Pas du curseur (1, 5, 0,5…)"),
  unite: z.string().describe("Unité affichée (%, jours, €, kWh…) ; chaîne vide sans unité"),
  reponse: z.number().describe("Valeur juste, sourcée"),
  tolerance: z.number().describe("Écart accepté comme juste, dans l'unité"),
  feedback_bas: z.string().describe("Feedback si l'estimation est trop basse : ce que cette sous-estimation coûte dans le métier"),
  feedback_haut: z.string().describe("Feedback si l'estimation est trop haute"),
  explication: z.string().describe("D'où vient la valeur juste et pourquoi elle compte"),
  source: z.string().describe("Source de la valeur ; « à vérifier » si elle n'est pas sûre"),
});

export const DemonstrationIA = z.object({
  genre: z.literal("demonstration"),
  objectif: z.string().describe("Le geste ou la procédure montrée, en une phrase"),
  etapes: z.array(z.object({
    action: z.string().describe("Ce que fait l'expert à cette étape"),
    pourquoi: z.string().describe("Pourquoi il le fait ainsi (le raisonnement d'expert)"),
    distracteurs: z.array(z.string()).describe("1 à 3 actions plausibles mais fausses à cette étape, pour la phase « à vous »"),
  })).describe("3 à 7 étapes dans l'ordre"),
});

export const SyntheseIA = z.object({
  genre: z.literal("synthese"),
  question_recul: z.string().describe("Question de recul sur ce que l'apprenant vient de faire, réponse libre (reste sur son poste)"),
  carte: z.array(z.object({
    notion: z.string(),
    lien: z.string().describe("Ce qu'il faut retenir de la notion et son lien avec les autres, en une ou deux phrases"),
  })).describe("Carte de synthèse : 3 à 6 notions"),
  plan_action: z.array(z.object({
    rubrique: z.string().describe("Champ du plan d'action (action, échéance, indicateur, ressource…)"),
    aide: z.string().describe("Aide à la saisie, avec un exemple court"),
  })).describe("Plan d'action personnel téléchargeable : 3 à 5 rubriques"),
});

export const MediaIA = z.object({
  genre: z.literal("media"),
  nature: z.enum(["video", "audio"]),
  titre: z.string(),
  script: z.string().describe("Script complet du média, à tourner ou enregistrer (jamais présenté comme déjà produit)"),
  decoupage: z.array(z.object({
    debut: z.number().describe("Début en secondes"),
    fin: z.number().describe("Fin en secondes"),
    texte: z.string().describe("Texte prononcé (sert aux sous-titres)"),
  })).describe("Découpage horodaté qui sert de sous-titres une fois le média produit"),
  transcription: z.string().describe("Transcription complète, toujours affichée à côté du média"),
  alternative: z.string().describe("Alternative textuelle : ce que montre l'image, pour qui ne la voit pas ; chaîne vide pour un audio"),
  fichier: z.string().describe("Fichier déposé par l'équipe ; toujours chaîne vide dans une proposition de l'IA"),
});

export const ActiviteIA = z.discriminatedUnion("genre", [CoursIA, QcmIA, TrousIA, BranchesIA, DecisionsIA, ErreursIA, TriIA, ProductionIA, InformationIA, ZonesIA, CurseurIA, DemonstrationIA, SyntheseIA, MediaIA]);
export type Activite = z.infer<typeof ActiviteIA>;
export type Genre = Activite["genre"];

export const ProductionModuleIA = z.object({
  ecrans: z.array(z.object({
    ordre: z.number().int().describe("Numéro de l'écran dans le module (E1 = 1…)"),
    activite: ActiviteIA,
  })),
});

const SCHEMAS_GENRE = {
  cours: CoursIA, qcm: QcmIA, trous: TrousIA, branches: BranchesIA, decisions: DecisionsIA, erreurs: ErreursIA, tri: TriIA,
  production: ProductionIA, information: InformationIA, zones: ZonesIA, curseur: CurseurIA, demonstration: DemonstrationIA,
  synthese: SyntheseIA, media: MediaIA,
} as const;

/**
 * Format d'une activité limité aux formes demandées. La sortie structurée de l'API compile le
 * schéma en grammaire : avec les 14 formes à la fois, elle dépasse la taille admise. On n'envoie
 * donc que les formes possibles pour les écrans en cours (dans l'ordre de GENRES_POSSIBLES).
 */
export function schemaActivite(genres: readonly Genre[]) {
  const liste = [...new Set(genres)].map((g) => SCHEMAS_GENRE[g]);
  if (!liste.length) return ActiviteIA;
  if (liste.length === 1) return liste[0];
  return z.discriminatedUnion("genre", liste as unknown as [typeof CoursIA, typeof QcmIA]);
}

/**
 * Répartit les écrans d'un module en lots d'au plus `max` formes différentes (forme attendue de
 * chaque écran), dans l'ordre : chaque lot est produit par un appel dont le format reste petit.
 */
export function lotsParForme<T extends { genres: readonly string[] }>(ecrans: T[], max = 3): T[][] {
  const lots: T[][] = [];
  let formes = new Set<string>();
  for (const e of ecrans) {
    const g = e.genres[0] ?? "information";
    const courant = lots[lots.length - 1];
    if (courant && (formes.has(g) || formes.size < max)) {
      courant.push(e);
      formes.add(g);
    } else {
      lots.push([e]);
      formes = new Set([g]);
    }
  }
  return lots;
}

/** Format de production d'un module, limité aux formes possibles de ses écrans. */
export function schemaProductionModule(genres: readonly Genre[]) {
  return z.object({
    ecrans: z.array(z.object({
      ordre: z.number().int().describe("Numéro de l'écran dans le module (E1 = 1…)"),
      activite: schemaActivite(genres),
    })),
  });
}

export const LIBELLES_GENRE: Record<Genre, string> = {
  cours: "Partie de cours",
  qcm: "QCM",
  trous: "Texte à trous",
  branches: "Scénario à embranchements",
  decisions: "Cas à décisions avec dossier",
  erreurs: "Recherche d’erreurs",
  tri: "Tri et classement",
  production: "Production et auto-évaluation",
  information: "Écran d’information",
  zones: "Zones à explorer",
  curseur: "Curseur d’estimation",
  demonstration: "Démonstration puis à refaire",
  synthese: "Recul, carte de synthèse et plan d’action",
  media: "Média (audio ou vidéo)",
};

/** Formes jouables possibles pour chaque type d'activité du storyboard (la première est la forme attendue). */
export const GENRES_POSSIBLES: Record<TypeActivite, readonly Genre[]> = {
  objectifs_module: ["information"],
  cours: ["cours", "information"],
  synthese_a_retenir: ["information", "synthese"],
  situation_pari: ["qcm"],
  apport_explorable: ["cours", "zones", "information"],
  demonstration_a_refaire: ["demonstration", "tri"],
  enquete_dossier: ["decisions"],
  cas_decisions: ["decisions"],
  scenario_embranchements: ["branches"],
  recherche_erreurs: ["erreurs"],
  tri_classement: ["tri"],
  zones_explorer: ["zones", "information"],
  curseur_estimation: ["curseur", "qcm"],
  production_autoevaluation: ["production"],
  qcm: ["qcm", "trous"],
  recul_synthese: ["synthese", "production"],
  media: ["media", "information"],
  points_de_vue_experts: ["information", "qcm"],
  positionnement: ["qcm", "trous"],
  classe_virtuelle: ["information"],
  forum: ["information"],
  presentiel: ["information"],
};

/**
 * L'activité donne-t-elle un score ? La production et la synthèse sont auto-évaluées,
 * le cours, l'information et le média ne se notent pas, les zones seulement si une question les suit.
 */
export function estNotee(a: Genre | Activite): boolean {
  const g = typeof a === "string" ? a : a.genre;
  if (g === "zones") return typeof a !== "string" && a.genre === "zones" && a.questions.length > 0;
  return !["cours", "production", "information", "synthese", "media"].includes(g);
}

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
    case "cours":
      if (!a.sections.some((x) => x.texte.trim())) p.push("La partie de cours n’a aucun texte.");
      if (a.sections.some((x) => !x.intertitre.trim() && x.texte.trim())) p.push("Une partie du cours n’a pas d’intertitre.");
      if (!a.a_retenir.trim()) p.push("Pas de phrase à retenir.");
      for (const sc of a.schemas) p.push(...problemesSchema(sc));
      break;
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
    case "zones":
      if (a.zones.length < 2) p.push("Moins de deux zones à explorer.");
      if (a.zones.some((z) => !z.libelle.trim() || !z.detail.trim())) p.push("Une zone n’a pas de nom ou pas de contenu.");
      a.questions.forEach((q, i) => {
        if (q.choix.filter((c) => c.correct).length < 1) p.push(`Question ${i + 1} : aucune bonne réponse.`);
        if (q.type === "unique" && q.choix.filter((c) => c.correct).length > 1) p.push(`Question ${i + 1} : il faut exactement une bonne réponse.`);
        if (sansFeedback(q.choix)) p.push(`Question ${i + 1} : un choix n’a pas de feedback.`);
      });
      break;
    case "curseur":
      if (!(a.max > a.min)) p.push("Le maximum du curseur doit être supérieur au minimum.");
      if (!(a.pas > 0)) p.push("Le pas du curseur doit être positif.");
      if (a.reponse < a.min || a.reponse > a.max) p.push("La valeur juste est hors du curseur.");
      if (a.tolerance < 0) p.push("La tolérance ne peut pas être négative.");
      if (!a.feedback_bas.trim() || !a.feedback_haut.trim()) p.push("Feedback manquant pour une estimation trop basse ou trop haute.");
      if (!a.source.trim()) p.push("La valeur juste n’a pas de source (écrire « à vérifier » si besoin).");
      break;
    case "demonstration":
      if (a.etapes.length < 2) p.push("Moins de deux étapes dans la démonstration.");
      a.etapes.forEach((e, i) => {
        if (!e.action.trim()) p.push(`Étape ${i + 1} : action vide.`);
        if (!e.pourquoi.trim()) p.push(`Étape ${i + 1} : le raisonnement de l’expert manque.`);
        if (!e.distracteurs.some((d) => d.trim())) p.push(`Étape ${i + 1} : aucune action fausse à proposer pour la phase « à vous ».`);
      });
      break;
    case "synthese":
      if (!a.question_recul.trim()) p.push("Pas de question de recul.");
      if (a.carte.length < 2) p.push("La carte de synthèse a moins de deux notions.");
      if (!a.plan_action.length) p.push("Le plan d’action n’a aucune rubrique.");
      break;
    case "media":
      if (!a.script.trim()) p.push("Le script du média est vide.");
      if (!a.transcription.trim()) p.push("Pas de transcription : le média n’est pas accessible sans elle.");
      if (a.nature === "video" && !a.alternative.trim()) p.push("Pas d’alternative textuelle pour la vidéo.");
      if (a.fichier && !a.decoupage.length) p.push("Média déposé sans sous-titres (découpage vide).");
      if (a.decoupage.some((d) => !(d.fin > d.debut) || !d.texte.trim())) p.push("Un passage du découpage a des temps incohérents ou pas de texte.");
      break;
  }
  return p;
}

/** Problèmes d'un schéma : trop peu d'éléments, colonnes ou parents manquants, alternative absente. */
export function problemesSchema(sc: Schema): string[] {
  const p: string[] = [];
  const nom = sc.titre.trim() ? `Schéma « ${sc.titre.trim()} »` : "Schéma";
  const items = sc.items.filter((x) => x.libelle.trim());
  if (items.length < 2) p.push(`${nom} : moins de deux éléments.`);
  if (items.length > 10) p.push(`${nom} : plus de dix éléments, illisible à l’écran.`);
  if (!sc.alternative.trim()) p.push(`${nom} : pas d’alternative textuelle.`);
  if (sc.forme === "comparaison" && new Set(items.map((x) => x.groupe.trim()).filter(Boolean)).size < 2) p.push(`${nom} : une comparaison demande au moins deux colonnes (champ « groupe »).`);
  if (sc.forme === "hierarchie") {
    const libelles = new Set(items.map((x) => x.libelle.trim()));
    const inconnus = items.filter((x) => x.groupe.trim() && !libelles.has(x.groupe.trim()));
    if (inconnus.length) p.push(`${nom} : parent introuvable pour ${inconnus.map((x) => `« ${x.libelle} »`).join(", ")}.`);
  }
  return p;
}

/** Résumé court d'une activité pour les listes (« 3 questions », « 6 nœuds, 3 fins »…). */
export function resumeActivite(a: Activite): string {
  switch (a.genre) {
    case "cours": return `${a.sections.length} partie(s)${a.schemas.length ? ", avec schéma" : ""}`;
    case "qcm": return `${a.questions.length} question(s)`;
    case "trous": return `${a.trous.length} trou(s)`;
    case "branches": return `${a.noeuds.length} situation(s), ${a.fins.length} fin(s)`;
    case "decisions": return `${a.dossier.length} document(s), ${a.etapes.length} décision(s)`;
    case "erreurs": return `${a.segments.filter((s) => s.erreur).length} erreur(s) sur ${a.segments.length} passage(s)`;
    case "tri": return a.mode === "ordre" ? `${a.elements.length} éléments à ordonner` : `${a.elements.length} éléments, ${a.categories.length} catégories`;
    case "production": return `${a.grille.length} critère(s) d’auto-évaluation`;
    case "information": return `${a.points_cles.length} point(s) clé(s)`;
    case "zones": return `${a.zones.length} zone(s)${a.questions.length ? `, ${a.questions.length} question(s)` : ""}`;
    case "curseur": return `Estimation entre ${a.min} et ${a.max}${a.unite ? ` ${a.unite}` : ""}`;
    case "demonstration": return `${a.etapes.length} étape(s) montrées puis à refaire`;
    case "synthese": return `${a.carte.length} notion(s), plan d’action en ${a.plan_action.length} rubrique(s)`;
    case "media": return `${a.nature === "video" ? "Vidéo" : "Audio"} ${a.fichier ? "déposé(e)" : "à produire"}`;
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
    // Un média n'existe que déposé par l'équipe : jamais de nom de fichier venu de l'IA.
    retenues.push(s.activite.genre === "media" ? { ...s, activite: { ...s.activite, fichier: "" } } : s);
    if (!genresPour(e.type_activite).includes(s.activite.genre)) hors_type.push(s.ordre);
  }
  const manquants = ecrans.filter((e) => !e.activite_modifiee && !vus.has(e.ordre)).map((e) => e.ordre);
  return { retenues, manquants, hors_type };
}
