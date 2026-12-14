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
