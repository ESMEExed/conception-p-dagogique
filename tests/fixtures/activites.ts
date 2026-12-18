// Activités simulées (ce que l'IA rendrait), une de chaque famille, pour les tests unitaires,
// en base et de bout en bout. Contenus fictifs, sans donnée personnelle.
import type { Activite, Genre } from "@/lib/elearning/activites";

export const ACTIVITES: Record<Genre, Activite> = {
  cours: {
    genre: "cours",
    introduction: "Avant de répondre à un appel d’offres, il faut savoir lire le dossier de consultation : c’est lui qui dit comment l’acheteur choisira.",
    sections: [
      { intertitre: "Les pièces du dossier", texte: "Le règlement de la consultation fixe les règles du jeu : délais, pièces à fournir, critères de jugement.\nLe cahier des charges décrit le besoin ; le bordereau de prix, la forme du chiffrage." },
      { intertitre: "Les critères de jugement", texte: "Chaque critère a un poids. Un critère technique à 60 % demande un mémoire travaillé ; un prix à 70 % pousse à optimiser le chiffrage." },
    ],
    exemple: "Un acheteur public pondère prix 40 %, valeur technique 50 %, délai 10 % : le mémoire technique pèse plus que le prix.",
    a_retenir: "Lire le règlement et ses critères avant le cahier des charges : ils disent où mettre l’effort.",
    schemas: [
      {
        forme: "etapes",
        titre: "Lire un dossier de consultation",
        items: [
          { libelle: "Règlement de la consultation", detail: "Délais, pièces, critères", groupe: "" },
          { libelle: "Critères et pondération", detail: "Où se gagne l’offre", groupe: "" },
          { libelle: "Cahier des charges", detail: "Le besoin à couvrir", groupe: "" },
          { libelle: "Décision go / no-go", detail: "Répondre ou non", groupe: "" },
        ],
        alternative: "Quatre étapes dans l’ordre : règlement, critères, cahier des charges, puis décision de répondre ou non.",
      },
    ],
  },
  qcm: {
    genre: "qcm",
    questions: [
      {
        type: "unique",
        enonce: "Le dossier de consultation arrive : que regardez-vous en premier ?",
        choix: [
          { texte: "Les critères de jugement des offres", correct: true, feedback: "Oui : ils disent ce qui fera gagner, donc où mettre vos efforts." },
          { texte: "Le nombre de pages du cahier des charges", correct: false, feedback: "Le volume ne dit rien de vos chances ; un dossier court peut cacher une exigence bloquante." },
          { texte: "Le logo de l’acheteur", correct: false, feedback: "Connaître l’acheteur compte, mais pas avant de savoir comment il notera." },
        ],
        indice: "Pensez à ce qui sera noté.",
        explication: "Les critères de jugement et leur pondération orientent toute la réponse.",
      },
      {
        type: "multiple",
        enonce: "Quels éléments peuvent faire écarter une offre sans examen ?",
        choix: [
          { texte: "Une pièce administrative manquante", correct: true, feedback: "Oui : l’offre peut être déclarée irrégulière." },
          { texte: "Une remise hors délai", correct: true, feedback: "Oui : une offre reçue après la date limite n’est pas ouverte." },
          { texte: "Un mémoire technique de 12 pages", correct: false, feedback: "La longueur n’est pas un motif de rejet, sauf limite fixée au règlement." },
        ],
        indice: "Deux réponses sont justes.",
        explication: "Complétude et délai sont vérifiés avant toute notation.",
      },
    ],
  },
  trous: {
    genre: "trous",
    consigne: "Complétez la note interne.",
    texte: "Avant de répondre, on vérifie le [1] de remise et les [2] de jugement.",
    trous: [
      { reponses: ["délai", "delai", "date limite"], indice: "Une question de calendrier." },
      { reponses: ["critères", "criteres"], indice: "Ce sur quoi l’acheteur note." },
    ],
    explication: "Le délai conditionne la faisabilité, les critères orientent l’effort.",
  },
  branches: {
    genre: "branches",
    depart: "n1",
    noeuds: [
      {
        id: "n1",
        situation: "Votre directeur passe la tête : « Alors, on y va ? »",
        choix: [
          { texte: "Je propose une réponse argumentée demain matin", vers: "n2", feedback: "Prendre le temps d’analyser évite une décision à l’aveugle." },
          { texte: "Oui, on y va", vers: "f2", feedback: "Décider sans analyse expose l’entreprise à un marché intenable." },
        ],
      },
      {
        id: "n2",
        situation: "Le lendemain, vous avez repéré une pénalité de retard très lourde.",
        choix: [
          { texte: "Je le signale avec une estimation du risque", vers: "f1", feedback: "Votre directeur décide en connaissance de cause." },
          { texte: "Je n’en parle pas pour ne pas l’inquiéter", vers: "f2", feedback: "Le risque découvert trop tard coûtera bien plus cher." },
        ],
      },
    ],
    fins: [
      { id: "f1", titre: "Décision éclairée", bilan: "Vous avez rendu un avis argumenté, risque chiffré compris.", reussite: true },
      { id: "f2", titre: "Décision risquée", bilan: "L’entreprise s’engage sans mesurer les pénalités. Un expert aurait chiffré le risque d’abord.", reussite: false },
    ],
  },
  decisions: {
    genre: "decisions",
    dossier: [
      { titre: "Courriel de l’acheteur", contenu: "Les questions sont reçues jusqu’à 10 jours avant la date limite." },
      { titre: "Extrait du règlement de consultation", contenu: "Prix : 40 %. Valeur technique : 60 %." },
    ],
    etapes: [
      {
        situation: "Il reste 15 jours avant la date limite.",
        question: "Une exigence vous paraît ambiguë. Que faites-vous ?",
        choix: [
          { texte: "Je pose la question à l’acheteur maintenant", correct: true, feedback: "Vous êtes dans le délai des questions : la réponse profitera à votre offre." },
          { texte: "J’interprète au mieux", correct: false, feedback: "Une mauvaise interprétation peut rendre l’offre irrégulière." },
        ],
        indice: "Relisez le courriel de l’acheteur.",
      },
      {
        situation: "La valeur technique pèse 60 %.",
        question: "Où mettez-vous l’effort principal ?",
        choix: [
          { texte: "Dans le mémoire technique", correct: true, feedback: "C’est le critère le plus pondéré." },
          { texte: "Dans une baisse de prix", correct: false, feedback: "Le prix ne pèse que 40 % : baisser le prix rapporte moins que soigner le mémoire." },
        ],
        indice: "Regardez la pondération.",
      },
    ],
  },
  erreurs: {
    genre: "erreurs",
    consigne: "Repérez les passages erronés de ce mémoire technique.",
    document: "Mémoire technique (extrait)",
    segments: [
      { texte: "Notre équipe compte trois ingénieurs certifiés.", erreur: false, explication: "" },
      { texte: "Nous livrerons sous 18 mois alors que le cahier des charges impose 12 mois.", erreur: true, explication: "Le délai proposé contredit l’exigence : l’offre serait non conforme." },
      { texte: "Un planning détaillé figure en annexe 2.", erreur: false, explication: "" },
      { texte: "Le prix est indiqué hors taxes et toutes taxes, sans précision du taux.", erreur: true, explication: "Le taux appliqué doit être précisé pour éviter toute ambiguïté." },
    ],
  },
  tri: {
    genre: "tri",
    mode: "categories",
    consigne: "Classez chaque élément du dossier.",
    categories: ["Pièce administrative", "Pièce technique"],
    elements: [
      { texte: "Attestation d’assurance", categorie: "Pièce administrative", rang: 0, explication: "Elle prouve la capacité de l’entreprise." },
      { texte: "Mémoire technique", categorie: "Pièce technique", rang: 0, explication: "Il décrit la façon de réaliser la prestation." },
      { texte: "Planning de réalisation", categorie: "Pièce technique", rang: 0, explication: "Il montre la faisabilité dans les délais." },
    ],
  },
  production: {
    genre: "production",
    consigne: "Remplissez votre grille go / no-go pour le dossier du cas.",
    modele: "Critère | Notre situation | Go / No-go\nDélai | … | …\nCompétences | … | …\nRisque financier | … | …",
    grille: [
      { critere: "Chaque critère est renseigné", indicateur: "Aucune case vide" },
      { critere: "La décision est argumentée", indicateur: "Au moins un fait du dossier par critère" },
      { critere: "Le risque est chiffré", indicateur: "Un ordre de grandeur en euros ou en jours" },
    ],
    exemple_expert: "Délai : 12 mois tenables avec deux équipes, go. Compétences : présentes en interne, go. Risque : pénalités de 1 % par jour, à négocier, go sous réserve.",
  },
  information: {
    genre: "information",
    points_cles: ["Les critères de jugement orientent la réponse.", "Le délai de questions est court : anticipez."],
    a_retenir: "Lisez le règlement de consultation avant le cahier des charges.",
  },
  zones: {
    genre: "zones",
    consigne: "Ouvrez chaque partie du règlement de consultation.",
    schema: "Règlement de consultation (structure type)",
    zones: [
      { libelle: "Objet du marché", detail: "Ce qui est acheté : vérifiez que c’est bien votre métier." },
      { libelle: "Critères de jugement", detail: "Leur pondération dit où mettre l’effort." },
      { libelle: "Date limite", detail: "Une offre reçue après l’heure n’est pas ouverte." },
    ],
    questions: [
      {
        type: "unique",
        enonce: "Quelle partie lisez-vous pour savoir où mettre l’effort ?",
        choix: [
          { texte: "Les critères de jugement", correct: true, feedback: "Oui : la pondération oriente la réponse." },
          { texte: "L’objet du marché", correct: false, feedback: "Il dit quoi, pas comment vous serez noté." },
        ],
        indice: "Pensez à la notation.",
        explication: "Les critères et leur pondération orientent l’effort.",
      },
    ],
  },
  curseur: {
    genre: "curseur",
    question: "Quelle part de la note pèse en général la valeur technique dans ce type de marché ?",
    min: 0,
    max: 100,
    pas: 5,
    unite: "%",
    reponse: 60,
    tolerance: 10,
    feedback_bas: "Sous-estimer la valeur technique conduit à tout miser sur le prix.",
    feedback_haut: "Le prix garde un poids réel : ne le négligez pas.",
    explication: "Dans le cas étudié, le règlement fixe 60 % pour la valeur technique.",
    source: "Règlement de consultation du cas fictif",
  },
  demonstration: {
    genre: "demonstration",
    objectif: "Préparer une décision go / no-go en quatre gestes.",
    etapes: [
      { action: "Lire le règlement de consultation", pourquoi: "Il fixe les règles du jeu.", distracteurs: ["Ouvrir directement le bordereau des prix"] },
      { action: "Lister les exigences bloquantes", pourquoi: "Une seule suffit à écarter l’offre.", distracteurs: ["Compter les pages du dossier"] },
      { action: "Chiffrer le risque principal", pourquoi: "La décision se prend sur des faits.", distracteurs: ["Demander l’avis du commercial"] },
    ],
  },
  synthese: {
    genre: "synthese",
    question_recul: "Qu’est-ce qui vous a fait changer d’avis pendant ce module ?",
    carte: [
      { notion: "Critères de jugement", lien: "Ils orientent l’effort de rédaction." },
      { notion: "Go / no-go", lien: "Il se décide avec les critères et le risque chiffré." },
      { notion: "Mémoire technique", lien: "Il répond point par point aux critères." },
    ],
    plan_action: [
      { rubrique: "Action", aide: "Ex. : relire le prochain règlement avec la grille." },
      { rubrique: "Échéance", aide: "Ex. : avant la fin du mois." },
      { rubrique: "Indicateur", aide: "Ex. : grille remplie pour chaque consultation." },
    ],
  },
  media: {
    genre: "media",
    nature: "video",
    titre: "Le témoignage d’une acheteuse (fictif)",
    script: "Une acheteuse fictive explique ce qu’elle regarde en premier dans une offre.",
    decoupage: [
      { debut: 0, fin: 6, texte: "Bonjour, je lis chaque offre avec la grille de notation." },
      { debut: 6, fin: 12, texte: "Ce qui fait la différence, c’est la réponse point par point." },
    ],
    transcription: "Bonjour, je lis chaque offre avec la grille de notation. Ce qui fait la différence, c’est la réponse point par point.",
    alternative: "Une femme assise à un bureau parle face caméra, un dossier ouvert devant elle.",
    fichier: "",
  },
};

/** Ordre de remise en ordre (variante du tri). */
export const TRI_ORDRE: Activite = {
  genre: "tri",
  mode: "ordre",
  consigne: "Remettez les étapes de la réponse dans l’ordre.",
  categories: [],
  elements: [
    { texte: "Lire le règlement de consultation", categorie: "", rang: 1, explication: "Il fixe les règles du jeu." },
    { texte: "Décider go / no-go", categorie: "", rang: 2, explication: "Avant d’engager du temps de rédaction." },
    { texte: "Rédiger le mémoire technique", categorie: "", rang: 3, explication: "Une fois la décision prise." },
  ],
};

/**
 * Activités d'un module pour ses écrans (ordre 1, 2…). Module 1 : embranchements, décisions,
 * erreurs, tri… ; module 2 : QCM, texte à trous, information, remise en ordre… ; le dernier
 * écran de chaque module est une production.
 */
export function activitesSimulees(module: number, ordres: number[]): { ordre: number; activite: Activite }[] {
  const suite: Activite[] = module === 1
    ? [ACTIVITES.branches, ACTIVITES.decisions, ACTIVITES.erreurs, ACTIVITES.tri]
    : [ACTIVITES.qcm, ACTIVITES.trous, ACTIVITES.information, TRI_ORDRE];
  const tri = [...ordres].sort((a, b) => a - b);
  return tri.map((ordre, i) => ({ ordre, activite: i === tri.length - 1 ? ACTIVITES.production : suite[Math.min(i, suite.length - 1)] }));
}
