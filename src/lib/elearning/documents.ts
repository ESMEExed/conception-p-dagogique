/**
 * Documents d'accompagnement du module e-learning (étape « Contrôle et export ») : questions à
 * importer dans Queoval, capsules d'ancrage J+3 / J+10 / J+30, fiche d'information de la
 * formation à distance (article D. 6313-3-1 du Code du travail) et guide de mise en ligne.
 *
 * Tout est construit à partir du storyboard et des activités produites, sans appel à l'IA :
 * rien n'est inventé, et ce qui manque (assistance, contacts) bloque le document au lieu d'être
 * rempli à la place de l'équipe. Fonctions pures, testées ; la mise en forme Word est ailleurs.
 */
import type { Cellule, Feuille } from "@/lib/tableur";
import { lireActivite } from "./lecteur";
import type { Activite } from "./activites";
import { LIBELLES_ACTIVITE, LIBELLES_FORMAT, duree, type FormatElearning, type TypeActivite } from "./regles";
import { LIBELLES_EVALUATION, dureeEcran, identifiantEcran, type ContenuEcran, type Evaluation, type ModuleStoryboard, type Storyboard } from "./storyboard";
import { LIBELLES_VERSION, limiteSuspend, type VersionScorm } from "./scorm";

export class ErreurDocument extends Error {}

/** Documents téléchargeables à l'étape « Contrôle et export ». */
export const DOCUMENTS = ["storyboard", "fiche-distance", "guide", "ancrage", "queoval"] as const;
export type DocumentElearning = (typeof DOCUMENTS)[number];

export const LIBELLES_DOCUMENT: Record<DocumentElearning, { titre: string; format: "Word" | "Excel"; aide: string }> = {
  storyboard: { titre: "Storyboard", format: "Word", aide: "Scénario, couverture des objectifs et chaque écran, pour relecture hors de l’outil." },
  "fiche-distance": { titre: "Fiche d’information à distance", format: "Word", aide: "Article D. 6313-3-1 : assistance, activités et durées, évaluations. À remettre avant l’entrée en formation." },
  guide: { titre: "Guide de mise en ligne", format: "Word", aide: "Réglages de Moodle et des autres plateformes, essais à faire avant d’ouvrir aux apprenants." },
  ancrage: { titre: "Capsules d’ancrage J+3, J+10, J+30", format: "Word", aide: "Trois rappels espacés après le module, à envoyer par courriel ou à publier." },
  queoval: { titre: "Questions pour Queoval", format: "Excel", aide: "Questions à choix des activités, si l’évaluation se fait sur Queoval plutôt que dans le paquet." },
};


/** Un écran tel que les documents le lisent : contenu du storyboard et activité produite. */
export type EcranDocument = { module: number; ordre: number; contenu: ContenuEcran; activite: unknown };

const LETTRES = ["A", "B", "C", "D", "E", "F", "G", "H"];

/* ------------------------------------------------------------------ questions (Queoval) */

export type QuestionExport = {
  ecran: string;
  module: number;
  objectif: number;
  evaluation: Evaluation;
  type: "unique" | "multiple";
  enonce: string;
  choix: string[];
  /** Index des bonnes réponses (au moins une). */
  bonnes: number[];
  explication: string;
};

type ChoixActivite = { texte: string; correct: boolean; feedback: string };

function question(e: EcranDocument, type: "unique" | "multiple", enonce: string, choix: ChoixActivite[], explication: string): QuestionExport | null {
  const bonnes = choix.map((c, i) => (c.correct ? i : -1)).filter((i) => i >= 0);
  // Une question sans bonne réponse, ou à choix unique avec plusieurs bonnes réponses, n'est pas exportable
  if (!enonce.trim() || choix.length < 2 || choix.length > LETTRES.length || !bonnes.length || (type === "unique" && bonnes.length > 1)) return null;
  const juste = choix.find((c) => c.correct);
  return {
    ecran: identifiantEcran(e), module: e.module, objectif: e.contenu.objectif, evaluation: e.contenu.evaluation,
    type, enonce: enonce.trim(), choix: choix.map((c) => c.texte), bonnes,
    explication: (explication || juste?.feedback || "").trim(),
  };
}

/**
 * Questions à choix des activités produites : QCM, questions posées après l'exploration de
 * zones, étapes des cas à décisions. Les autres activités (scénario, tri, production…) ne se
 * transposent pas en question fermée et restent dans le module.
 */
export function questionsDesEcrans(ecrans: EcranDocument[]): QuestionExport[] {
  const res: QuestionExport[] = [];
  for (const e of [...ecrans].sort((a, b) => a.module - b.module || a.ordre - b.ordre)) {
    const a: Activite | null = lireActivite(e.activite);
    if (!a) continue;
    if (a.genre === "qcm" || a.genre === "zones") {
      for (const q of a.questions) {
        const x = question(e, q.type, q.enonce, q.choix, q.explication);
        if (x) res.push(x);
      }
    } else if (a.genre === "decisions") {
      for (const et of a.etapes) {
        const x = question(e, "unique", [et.situation, et.question].filter((t) => t.trim()).join("\n"), et.choix, "");
        if (x) res.push(x);
      }
    }
  }
  return res;
}

/**
 * Classeur de questions pour Queoval (évaluation hors SCORM) : mêmes colonnes que l'export des
 * quiz de la conception guidée, plus le type de question, l'écran d'origine et l'évaluation prévue.
 */
export function feuillesQueoval(qs: QuestionExport[], d: { titre: string; reference: string | null; objectifs: string[] }): Feuille[] {
  const max = Math.max(4, ...qs.map((q) => q.choix.length));
  const ligne = (q: QuestionExport, i: number): Cellule[] => [
    i + 1,
    q.enonce,
    ...LETTRES.slice(0, max).map((_, k) => q.choix[k] ?? ""),
    q.bonnes.map((b) => LETTRES[b]).join(", "),
    q.type === "unique" ? "Choix unique" : "Choix multiple",
    `${q.objectif}. ${d.objectifs[q.objectif - 1] ?? ""}`,
    q.ecran,
    LIBELLES_EVALUATION[q.evaluation],
    q.explication,
  ];
  const colonnes = [
    { titre: "N°", largeur: 5 },
    { titre: "Question", largeur: 50 },
    ...LETTRES.slice(0, max).map((l) => ({ titre: `Proposition ${l}`, largeur: 28 })),
    { titre: "Bonne(s) réponse(s)", largeur: 12 },
    { titre: "Type", largeur: 14 },
    { titre: "Objectif visé", largeur: 36 },
    { titre: "Écran", largeur: 9 },
    { titre: "Évaluation prévue", largeur: 18 },
    { titre: "Explication", largeur: 45 },
  ];
  const consigne = "Questions tirées des activités notées du module e-learning, à importer dans Queoval quand l’évaluation se fait sur Queoval plutôt que dans le paquet SCORM.";
  const preambule: Cellule[][] = [["Module :", `${d.reference ? `${d.reference} · ` : ""}${d.titre}`], ["Consigne :", consigne]];
  const finales = qs.filter((q) => q.evaluation === "finale");
  const feuilles: Feuille[] = [{ nom: "Toutes les questions", preambule, colonnes, lignes: qs.map(ligne) }];
  if (finales.length) feuilles.push({ nom: "Évaluation finale", preambule, colonnes, lignes: finales.map(ligne) });
  return feuilles;
}

/* ------------------------------------------------------------------ capsules d'ancrage */

export type Capsule = {
  jour: 3 | 10 | 30;
  titre: string;
  intention: string;
  duree_min: number;
  blocs: { titre: string; lignes: string[] }[];
};

/**
 * Capsules d'ancrage après le module (rappels espacés) : J+3 se rappeler, J+10 s'entraîner,
 * J+30 appliquer. Construites à partir du storyboard (objectifs opérationnels, productions,
 * ancrage prévu) et des activités (à retenir, cartes de synthèse, questions, plan d'action).
 */
export function capsulesAncrage(sb: Storyboard, ecrans: EcranDocument[]): Capsule[] {
  const modules = sb.modules ?? [];
  if (!modules.length) throw new ErreurDocument("Le storyboard n’a pas encore de modules.");
  const activites = (n: number) => ecrans.filter((e) => e.module === n).sort((a, b) => a.ordre - b.ordre).map((e) => lireActivite(e.activite)).filter((a): a is Activite => !!a);
  const questions = questionsDesEcrans(ecrans);

  const j3 = modules.map((m, i) => {
    const retenir = activites(i + 1).flatMap((a) =>
      a.genre === "information" || a.genre === "cours" ? [a.a_retenir].filter(Boolean) : a.genre === "synthese" ? a.carte.map((c) => `${c.notion} : ${c.lien}`) : [],
    );
    return {
      titre: `Module ${i + 1} · ${m.titre}`,
      lignes: [
        `Sans rouvrir le module, écrivez en trois lignes comment vous vous y prendriez pour : ${m.objectif_operationnel.replace(/\.$/, "")}.`,
        ...(retenir.length ? ["Puis comparez avec l’essentiel :", ...retenir.slice(0, 4).map((t) => `• ${t}`)] : []),
      ],
    };
  });

  // Une question par module (la première prévue en évaluation, sinon la première), puis d'autres s'il en manque
  const choisies: QuestionExport[] = [];
  for (let n = 1; n <= modules.length; n++) {
    const du = questions.filter((q) => q.module === n);
    const q = du.find((x) => x.evaluation === "finale" || x.evaluation === "formative") ?? du[0];
    if (q) choisies.push(q);
  }
  for (const q of questions) if (choisies.length < 3 && !choisies.includes(q)) choisies.push(q);
  const j10 = choisies.slice(0, 6).map((q, i) => ({
    titre: `Question ${i + 1} (${q.ecran})`,
    lignes: [
      q.enonce,
      ...q.choix.map((c, k) => `${LETTRES[k]}. ${c}`),
      `Réponse : ${q.bonnes.map((b) => LETTRES[b]).join(", ")}${q.explication ? ` — ${q.explication}` : ""}`,
    ],
  }));

  const rubriques = new Set<string>();
  const plan = ecrans.map((e) => lireActivite(e.activite)).flatMap((a) => (a?.genre === "synthese" ? a.plan_action : []))
    .filter((p) => !rubriques.has(p.rubrique) && rubriques.add(p.rubrique));
  const j30 = [
    ...modules.map((m, i) => ({
      titre: `Module ${i + 1} · ${m.titre}`,
      lignes: [
        m.production ? `Ce que vous avez produit : ${m.production.replace(/\.$/, "")}.` : `Ce que vous saviez faire à la fin : ${m.objectif_operationnel.replace(/\.$/, "")}.`,
        "Depuis, l’avez-vous utilisé dans une situation réelle ? Qu’est-ce qui a marché, qu’est-ce qui a résisté ?",
      ],
    })),
    ...(plan.length ? [{ titre: "Votre plan d’action", lignes: ["Reprenez le plan d’action du module et faites le point :", ...plan.map((p) => `• ${p.rubrique} : où en êtes-vous ?`)] }] : []),
  ];

  return [
    {
      jour: 3, titre: "J+3 · Se rappeler", duree_min: 5, blocs: j3,
      intention: "Se remémorer sans support ce que chaque module a fait travailler : l’effort de rappel consolide la mémoire.",
    },
    {
      jour: 10, titre: "J+10 · S’entraîner", duree_min: 5, blocs: j10.length ? j10 : [{ titre: "Question", lignes: ["Aucune question à choix dans les activités : posez une question ouverte sur le cas fil rouge."] }],
      intention: "Répondre à quelques questions du module, mélangées, puis lire l’explication : l’espacement et le retour immédiat ancrent les notions.",
    },
    {
      jour: 30, titre: "J+30 · Appliquer", duree_min: 10, blocs: j30,
      intention: "Faire le point sur la mise en pratique au poste de travail : c’est le transfert qui fait la valeur de la formation.",
    },
  ];
}

/* ------------------------------------------------------------------ fiche d'information à distance */

export type FicheDistance = {
  titre: string;
  reference: string | null;
  format: string;
  duree_totale: string;
  assistance: { technique: string; pedagogique: string; delai: string };
  activites: { module: string; objectif: string; activites: string; duree: string }[];
  evaluations: string[];
  modalites: string[];
};

/**
 * Fiche d'information de la formation à distance (article D. 6313-3-1 du Code du travail) :
 * assistance technique et pédagogique, activités à distance avec leur durée moyenne estimée,
 * évaluations qui jalonnent ou concluent la formation. Refusée tant que l'assistance n'est pas
 * renseignée : elle n'est jamais inventée.
 */
export function ficheDistance(d: {
  titre: string; reference: string | null; format: FormatElearning | null; sb: Storyboard; ecrans: EcranDocument[];
  assistance: { technique?: string; pedagogique?: string; delai?: string }; motsParMinute: number; seuil: number; essais: number;
}): FicheDistance {
  const a = { technique: d.assistance.technique?.trim() ?? "", pedagogique: d.assistance.pedagogique?.trim() ?? "", delai: d.assistance.delai?.trim() ?? "" };
  const manque = [!a.technique && "assistance technique", !a.pedagogique && "assistance pédagogique", !a.delai && "délai de réponse"].filter(Boolean);
  if (manque.length) throw new ErreurDocument(`À renseigner d’abord à l’étape « Contrôle et export » (carte Assistance) : ${manque.join(", ")}.`);
  const modules: ModuleStoryboard[] = d.sb.modules ?? [];
  if (!modules.length) throw new ErreurDocument("Le storyboard n’a pas encore de modules.");
  let total = 0;
  const activites = modules.map((m, i) => {
    const du = d.ecrans.filter((e) => e.module === i + 1);
    const min = du.reduce((s, e) => s + dureeEcran(e.contenu, d.motsParMinute), 0);
    total += min;
    const types = [...new Set(du.map((e) => e.contenu.type_activite))].map((t) => LIBELLES_ACTIVITE[t as TypeActivite] ?? t);
    return { module: `${i + 1}. ${m.titre}`, objectif: m.objectif_operationnel, activites: types.join(", "), duree: duree(min) };
  });
  const notees = d.ecrans.filter((e) => e.contenu.evaluation === "formative" || e.contenu.evaluation === "finale");
  const evaluations = [
    d.sb.evaluation?.positionnement ? `Positionnement en début de parcours : ${d.sb.evaluation.positionnement}` : "",
    notees.length ? `${notees.filter((e) => e.contenu.evaluation === "formative").length} activité(s) d’évaluation formative jalonnent le parcours, avec un retour immédiat et expliqué.` : "",
    d.sb.evaluation?.finale ? `Évaluation finale : ${d.sb.evaluation.finale}` : "",
    `Seuil de réussite : ${d.seuil} % ; ${d.essais} essai(s) par question notée. Le résultat est transmis à la plateforme de formation.`,
  ].filter(Boolean);
  return {
    titre: d.titre, reference: d.reference,
    format: d.format ? LIBELLES_FORMAT[d.format].titre : "À préciser",
    duree_totale: duree(total),
    assistance: a,
    activites,
    evaluations,
    modalites: [
      "Accès : sur la plateforme de formation, avec l’identifiant communiqué à l’inscription ; navigateur récent, ordinateur, tablette ou téléphone.",
      "Parcours en autonomie, à votre rythme, sans limite de temps par écran ; la progression est enregistrée et le module reprend où vous l’avez quitté.",
      "Suivi : la plateforme enregistre la progression, le temps passé, le score et le résultat des activités notées (jamais vos réponses libres).",
      "Accessibilité : navigation au clavier, textes alternatifs, transcriptions des médias, animations désactivables.",
    ],
  };
}

/* ------------------------------------------------------------------ guide de mise en ligne */

export type GuideMiseEnLigne = { titre: string; sections: { titre: string; lignes: string[] }[] };

/** Guide de mise en ligne du paquet : réglages de la plateforme, essai, points de contrôle. */
export function guideMiseEnLigne(d: {
  titre: string; modules: number; duree: string; seuil: number; essais: number; tailleSuspend: number; assistance: { technique?: string; pedagogique?: string };
}): GuideMiseEnLigne {
  const v = (x: VersionScorm) => `${LIBELLES_VERSION[x]} (progression enregistrée jusqu’à ${limiteSuspend(x)} caractères ; ce module en utilise au plus ${d.tailleSuspend})`;
  return {
    titre: d.titre,
    sections: [
      {
        titre: "1. Choisir le paquet",
        lignes: [
          `${v("12")} : reconnu par toutes les plateformes. À choisir par défaut.`,
          `${v("2004")} : achèvement et réussite séparés, mesure de progression. À choisir si la plateforme le gère bien (Moodle, SCORM Cloud, 360Learning…).`,
          d.modules > 1 ? `Le module compte ${d.modules} modules : un seul paquet (suivi global), ou un paquet par module (chaque module suivi séparément).` : "Le module tient en un seul paquet.",
          "Le paquet s’exporte depuis l’étape « Contrôle et export », une fois le contrôle qualité validé. Ne le décompressez pas : il se dépose tel quel.",
        ],
      },
      {
        titre: "2. Déposer sur Moodle",
        lignes: [
          "Dans le cours : Activer le mode édition, puis Ajouter une activité ou ressource › Paquetage SCORM.",
          "Nom : l’intitulé du module ; Fichier : déposer le ZIP.",
          "Apparence : Afficher le paquetage dans la page actuelle (ou une nouvelle fenêtre si la plateforme l’exige), largeur 100 %.",
          `Note : méthode « Note la plus haute » ; note maximale 100 ; seuil de réussite ${d.seuil} % (le paquet l’applique déjà).`,
          "Tentatives : illimitées, « Forcer une nouvelle tentative » sur Non, pour que l’apprenant reprenne là où il s’est arrêté.",
          "Achèvement d’activité : « L’activité est achevée lorsque » le statut est « réussi » ou « terminé ».",
        ],
      },
      {
        titre: "3. Autres plateformes",
        lignes: [
          "Toute plateforme compatible SCORM : importer le ZIP comme « paquet SCORM » ou « contenu SCORM ». Le manifeste imsmanifest.xml est à la racine.",
          "Ne pas activer de lecteur « allégé » qui ne transmet pas les données de suivi.",
          "Le paquet ne fait aucun appel réseau : il fonctionne derrière un pare-feu et hors d’Internet.",
        ],
      },
      {
        titre: "4. Essayer avant d’ouvrir aux apprenants",
        lignes: [
          "Essai conseillé sur SCORM Cloud (compte gratuit) puis sur la plateforme réelle, avec un compte d’apprenant de test.",
          "Vérifier : l’accueil s’affiche (objectifs, durée, assistance, mentions) ; le module se joue au clavier ; une activité notée remonte un score.",
          "Quitter au milieu, rouvrir : le module reprend au bon écran.",
          `Aller au bout : le statut passe à « réussi » au-dessus de ${d.seuil} %, « échoué » en dessous, ou « terminé » s’il n’y a pas d’évaluation.`,
          "Ouvrir sur téléphone : l’écran s’adapte, sans défilement horizontal.",
        ],
      },
      {
        titre: "5. Informer les apprenants",
        lignes: [
          `Durée estimée : ${d.duree}, à son rythme. Joindre la fiche d’information de la formation à distance (document à part).`,
          `Assistance technique : ${d.assistance.technique?.trim() || "à renseigner avant la mise en ligne"}.`,
          `Assistance pédagogique : ${d.assistance.pedagogique?.trim() || "à renseigner avant la mise en ligne"}.`,
          "Programmer les capsules d’ancrage J+3, J+10 et J+30 (document à part) dans la plateforme ou par courriel.",
        ],
      },
      {
        titre: "6. En cas de problème",
        lignes: [
          "Le module annonce « mode aperçu » : la plateforme n’expose pas l’interface SCORM (paquet ouvert hors de la plateforme, ou lecteur non compatible).",
          "La progression n’est pas reprise : vérifier que les tentatives ne sont pas forcées à « nouvelle tentative », et que la version SCORM choisie dans la plateforme correspond au paquet.",
          "Score absent : le module ne contient peut-être pas d’activité notée ; il remonte alors « terminé » sans score.",
        ],
      },
    ],
  };
}
