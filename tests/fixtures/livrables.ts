import type { Memo, PartieExercices, PartieSupport } from "@/lib/livrables/schemas";

const notes = "Partez d’une question au groupe : qui a déjà obtenu une réponse inexacte d’un outil d’IA générative ? Recueillez deux exemples, puis montrez que la qualité dépend surtout de la consigne. Transition vers la méthode.";

/** Module de support de démonstration : un exemple de chaque type de diapositive. */
export const PARTIE_SUPPORT: PartieSupport = {
  titre: "Comprendre et structurer un prompt professionnel",
  objectifs: ["Expliquer le fonctionnement d’un modèle de langage", "Structurer un prompt en cinq composantes", "Vérifier une réponse avant de l’utiliser"],
  diapositives: [
    { type: "contenu", titre: "Un modèle de langage prédit, il ne sait pas", points: ["Il calcule la suite de mots la plus probable", "Il n’a pas accès à vos données internes par défaut", "Il peut produire une réponse plausible mais fausse", "La consigne oriente fortement le résultat"], colonne_droite: [], intitules_colonnes: [], a_retenir: "Toute réponse se vérifie avant d’être utilisée.", duree_minutes: 0, notes },
    { type: "etapes", titre: "Cinq composantes d’un prompt efficace", points: ["Rôle : qui l’IA doit incarner", "Contexte : la situation et le public", "Tâche : ce qu’il faut produire", "Format : la forme attendue", "Critères : comment juger la réponse"], colonne_droite: [], intitules_colonnes: [], a_retenir: "", duree_minutes: 0, notes },
    { type: "comparaison", titre: "Une consigne vague donne une réponse vague", points: ["« Écris un mail au client »", "Ton et longueur laissés au hasard", "Informations clés oubliées"], colonne_droite: ["Rôle, contexte et objectif du mail précisés", "Ton courtois, 120 mots au plus", "Trois informations à inclure listées"], intitules_colonnes: ["Prompt vague", "Prompt structuré"], a_retenir: "", duree_minutes: 0, notes },
    { type: "exemple", titre: "Le compte rendu de chantier de Léa", points: ["Léa, conductrice de travaux, rédige chaque semaine un compte rendu de réunion de chantier.", "Avec un prompt structuré et ses notes brutes, elle obtient un premier jet en deux minutes, qu’elle relit et complète."], colonne_droite: [], intitules_colonnes: [], a_retenir: "L’IA prépare, le professionnel valide.", duree_minutes: 0, notes },
    { type: "chiffres", titre: "Des gains réels sur les tâches de rédaction", points: ["2 min | pour un premier jet structuré", "3 | relectures recommandées sur un texte sensible", "0 | donnée confidentielle dans un outil grand public"], colonne_droite: [], intitules_colonnes: [], a_retenir: "", duree_minutes: 0, notes },
    { type: "activite", titre: "Réécrivez un prompt de votre quotidien", points: ["Choisissez une tâche de rédaction fréquente", "Écrivez le prompt en cinq composantes", "Testez-le et comparez avec votre version initiale", "Partagez le meilleur résultat avec votre binôme"], colonne_droite: [], intitules_colonnes: [], a_retenir: "", duree_minutes: 25, notes },
    { type: "synthese", titre: "À retenir de cette séquence", points: ["Le modèle prédit : vérifiez toujours", "Cinq composantes : rôle, contexte, tâche, format, critères", "Pas de donnée confidentielle dans un outil grand public"], colonne_droite: [], intitules_colonnes: [], a_retenir: "Prochaine séquence : vérifier et sécuriser les réponses.", duree_minutes: 0, notes },
  ],
};

export const MEMO: Memo = {
  titre: "Prompt engineering : l’essentiel",
  accroche: "Les repères pour obtenir des réponses fiables d’une IA générative au quotidien.",
  rubriques: [
    { titre: "Comment fonctionne l’outil", points: ["Il prédit des mots probables", "Il peut se tromper avec assurance"] },
    { titre: "Un bon prompt", points: ["Rôle, contexte, tâche, format, critères", "Des exemples si possible"] },
    { titre: "Vérifier", points: ["Sources, chiffres, noms propres", "Relecture humaine systématique"] },
    { titre: "Protéger", points: ["Aucune donnée confidentielle dans un outil grand public"] },
  ],
  methode: ["Cadrer : définir l’objectif", "Rédiger : les cinq composantes", "Tester : comparer deux versions", "Vérifier : relire et corriger"],
  pieges: ["Copier la réponse sans la relire", "Donner des données clients", "Demander trop de choses à la fois"],
  glossaire: [{ terme: "Prompt", definition: "Consigne donnée à l’outil." }, { terme: "Hallucination", definition: "Réponse plausible mais fausse." }],
  des_demain: ["Réécrire un prompt fréquent en cinq composantes", "Créer sa bibliothèque de prompts"],
};

export const PARTIE_EXERCICES: PartieExercices = {
  titre: "Comprendre et structurer un prompt professionnel",
  exercices: [
    {
      titre: "Du prompt vague au prompt structuré",
      type: "Exercice d’application",
      objectif: "Structurer un prompt en cinq composantes",
      duree_minutes: 25,
      organisation: "En binôme",
      contexte: "Vous êtes assistant de direction dans une PME industrielle fictive. Votre responsable vous demande un mail d’annonce d’un changement d’horaires d’ouverture du service client.",
      consignes: ["Écrivez un premier prompt spontané", "Réécrivez-le en cinq composantes", "Comparez les deux réponses obtenues"],
      production: "Deux prompts et les deux réponses commentées",
      corrige: ["Rôle : assistant de direction", "Contexte : changement d’horaires à compter du 1er du mois", "Format : mail de 120 mots au plus, ton courtois"],
      criteres: ["Les cinq composantes sont présentes", "La réponse obtenue est utilisable avec peu de retouches"],
      variantes: "Groupe avancé : ajouter une contrainte de traduction en anglais.",
    },
    {
      titre: "Repérer les erreurs d’une réponse",
      type: "Étude de cas",
      objectif: "Vérifier une réponse avant de l’utiliser",
      duree_minutes: 20,
      organisation: "Seul puis mise en commun",
      contexte: "Une réponse d’IA vous est fournie : elle contient trois erreurs factuelles et une donnée confidentielle.",
      consignes: ["Repérez les erreurs", "Proposez une correction"],
      production: "La réponse corrigée",
      corrige: ["Erreur 1 : date erronée", "Erreur 2 : chiffre non sourcé", "Erreur 3 : nom inventé"],
      criteres: ["Les trois erreurs sont repérées"],
      variantes: "",
    },
  ],
};
