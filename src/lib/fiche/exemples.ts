import type { Fiche } from "./schema";

/**
 * Fiche IA 300 transcrite depuis le catalogue 2027 (p. 34), telle qu'imprimée.
 * Sert d'exemple de style à Claude et de référence pour valider le rendu à l'écran,
 * en PDF et en Word. Les champs propres à Forge (plateau, note) sont neutres.
 */
export const FICHE_IA_300: Fiche = {
  titre: "Exploitez pleinement l’IA générative grâce au prompt engineering",
  thematique: "IA",
  duree_jours: 0.5,
  modalite: "Distanciel ou présentiel",
  catalogue: "socle",
  dispositifs: ["inter", "intra"],
  public_cible: "Tous collaborateurs",
  objectif_general:
    "Savoir formuler des prompts professionnels structurés et utiliser une IA générative dans le respect des règles de sécurité et de sobriété",
  objectifs: [
    "Comprendre le fonctionnement d’un modèle de langage et identifier les usages où l’IA générative apporte de la valeur.",
    "Structurer et maîtriser un prompt professionnel.",
    "Vérifier les sorties, protéger les données, ménager les ressources.",
  ],
  prerequis: ["Aucun prérequis nécessaire.", "Auto-positionnement individuel initial."],
  methodes: [
    "Format démonstratif et participatif : seul le formateur prompt en direct, et en cas de distanciel synchrone les participants interagissent via le chat et les sondages.",
  ],
  programme: [
    {
      titre: "Ouverture et démystification de l’IA",
      intro:
        "Ce que c’est, comment cela fonctionne dans les grandes lignes, et à quoi cela peut concrètement servir au quotidien.",
      points: [],
    },
    {
      titre: "La méthode R·C·T·F·C·E",
      intro:
        "Construction guidée d’un prompt professionnel sur un cas concret. Le formateur part d’un prompt minimal réflexe, puis enrichit progressivement avec les six briques de la méthode, en montrant l’écart de qualité à chaque étape.",
      points: [
        { label: "Le prompt réflexe", texte: "ce que la plupart des gens écrivent spontanément, et ses limites." },
        { label: "Les six briques", texte: "Rôle, Contexte, Tâche, Format, Contraintes, Exemple." },
        { label: "Démonstration en direct sur un cas métier", texte: "avant / après." },
      ],
    },
    {
      titre: "Techniques avancées de prompt engineering",
      intro:
        "Trois techniques qui distinguent les utilisateurs occasionnels des utilisateurs experts, démontrées en direct par le formateur sur des exemples concrets.",
      points: [
        { label: "Itérer", texte: "reformuler, préciser, contraindre : les trois réflexes pour rattraper une réponse imparfaite" },
        { label: "Chaîne de pensée", texte: "faire expliciter le raisonnement étape par étape pour les arbitrages complexes" },
        { label: "Reverse prompting", texte: "décrire le résultat attendu pour que l’IA écrive elle-même le prompt idéal." },
      ],
    },
    {
      titre: "Les 3 engagements d’usage responsable",
      intro:
        "Trois engagements simples à tenir au quotidien pour ancrer l’usage de l’IA dans une culture de rigueur et de responsabilité, illustrés par des cas concrets et complétés par un temps d’échange ouvert avec les participants.",
      points: [
        { label: "Vérifier", texte: "tout fait, chiffre ou citation produit par l’IA doit être contrôlé avant diffusion." },
        { label: "Protéger", texte: "ne jamais saisir de données sensibles ou confidentielles dans un outil grand public." },
        { label: "Ménager", texte: "utiliser l’IA quand elle apporte une vraie valeur, pas par réflexe." },
      ],
    },
  ],
  les_plus: [
    "Une méthode structurée démontrée en direct sur un cas métier.",
    "Les participants repartent avec des fiches mémo de prompt engineering.",
  ],
  plateau_technique: { necessaire: false, mention: "" },
  note_conception: "",
};

/**
 * Fiche SOFT 300 transcrite depuis le modèle PowerPoint « Fiche Prog » (mise à jour 10/08/26).
 * Modèle de rédaction de référence : séquences titrées par thème, puis une puce par notion.
 */
export const FICHE_SOFT_300: Fiche = {
  titre: "La communication au service du changement",
  thematique: "SOFT",
  duree_jours: 2,
  modalite: "Présentiel",
  catalogue: "socle",
  dispositifs: ["inter", "intra"],
  public_cible: "Managers, responsables communication, membres d’équipe de communication",
  objectif_general:
    "Appréhender par le prisme Exploitation/Terrain les besoins réels du dirigeant, de l’exploitant ou de celui qui gère le changement.",
  objectifs: [
    "Comprendre les problématiques du dirigeant",
    "S'adapter aux configurations du terrain",
    "Ajuster la communication à l'engagement émotionnel des équipes",
    "Mesurer l'efficacité de la communication dans le processus de changement.",
  ],
  prerequis: ["Aucun prérequis n’est exigé"],
  methodes: ["Apports ciblés", "Études de vos cas réels", "Mises en situation", "Ateliers collaboratifs", "Feedback et co-construction"],
  programme: [
    {
      titre: "Communication et changement",
      intro: "",
      points: [
        "Création du mur des attentes",
        "Jauger l’impact d’une information brute",
        "Qu’est-ce que le changement ?",
        "Contribution de la communication au succès du changement (Méthode de Kotter, Niveaux de Dilts)",
        "Approche systémique du changement",
        "Les étapes du changement et les approches de communication",
        "Prendre la mesure du changement dans son organisation",
        "Analyse dynamique du changement au travers de l’impact organisationnel, métier et outils (matrice OMOC, cartographie des acteurs du changement).",
      ].map((texte) => ({ label: "", texte })),
    },
    {
      titre: "Déployer sa communication",
      intro: "",
      points: [
        "Les clés de la motivation",
        "Motiver les acteurs à changer",
        "Préparer sa communication : objectifs, parties prenantes, message et moyens",
        "Matrice de plan de communication",
        "Valoriser la communication dans le processus de changement auprès du dirigeant",
        "Créer son plan de communication (mise en situation)",
        "Objectifs et moyens de communication",
        "Gestion des émotions, cause de la résistance au changement, conflits",
        "Demain : Vous et votre communication.",
      ].map((texte) => ({ label: "", texte })),
    },
  ],
  les_plus: [
    "Une pédagogie active fondée sur les cas réels des participants, avec feedback et co-construction",
    "Les participants créent leur plan de communication à l’aide de mises en situation.",
  ],
  plateau_technique: { necessaire: false, mention: "" },
  note_conception: "",
};
