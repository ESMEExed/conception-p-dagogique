// Sorties types du pipeline pour la fiche IA 300 (½ journée, 3 objectifs pédagogiques).
// Elles remplacent l'appel à Claude dans les tests : elles respectent les contrôles.
import type { Deroule, Quiz, SortieTexte } from "@/lib/pipeline/schemas";

export const texteEtape = (code: string): SortieTexte => ({
  synthese: `### Analyse ${code}\nLe public de collaborateurs non spécialistes découvre l’IA générative ; la formation part de leurs tâches réelles (rédaction, synthèse, recherche).\n- Situation cible : rédiger un prompt structuré pour un livrable courant.\n- Critère : sortie vérifiée et données protégées.`,
  points_cles: [`Point clé de ${code}`, "Ancrer chaque notion dans une tâche réelle"],
  points_a_valider: [],
});

const ligne = (horaire: string, duree: number, objectif: string, evaluation: string) => ({
  horaire,
  duree_heures: duree,
  objectif_general: objectif,
  sous_objectifs: "Identifier les usages pertinents\nFormuler une consigne précise",
  methodes: "Démonstration commentée puis atelier en binôme sur un cas apporté par les participants",
  contenus: "Fonctionnement d’un modèle de langage ; méthode R·C·T·F·C·E",
  ressources: "Support de cours, accès à un assistant d’IA générative, cas d’entreprise",
  evaluation,
});

export const DEROULE_IA300: Deroule = {
  objectif_strategique: "Rendre chaque collaborateur autonome et prudent dans l’usage professionnel de l’IA générative.",
  blocs: [
    { titre: "JOUR J - 3 jours", type: "avant", lignes: [{ ...ligne("", 0, "Situer son niveau de départ", "Quiz : test de positionnement"), duree_heures: 0.25 }] },
    {
      titre: "Jour 1 - Module 1 (1ère demi-journée)",
      type: "module",
      lignes: [
        ligne("09h00 - 09h15", 0.25, "Ouvrir la formation et recueillir les attentes", "Tour de table, retour sur le positionnement"),
        ligne("09h15 - 10h00", 0.75, "Comprendre le fonctionnement d’un modèle de langage", "Questions orales"),
        ligne("10h00 - 11h00", 1, "Structurer un prompt professionnel", "Prompt produit en atelier, corrigé collectivement"),
        ligne("11h00 - 12h00", 1, "Vérifier les sorties et protéger les données", "Grille de vérification appliquée à un cas"),
        ligne("12h00 - 12h30", 0.5, "Ancrer les acquis", "Quiz d’évaluation des acquis ; évaluation de satisfaction"),
      ],
    },
  ],
};

const question = (i: number, objectif: number, niveau: Quiz["questions"][number]["niveau_bloom"]) => ({
  enonce: `Question ${i} : dans une situation de travail courante, quelle pratique retenez-vous (cas ${i}) ?`,
  choix: [`Réponse A${i}`, `Réponse B${i}`, `Réponse C${i}`, `Réponse D${i}`],
  bonne_reponse: i % 4,
  objectif,
  niveau_bloom: niveau,
  explication: `La réponse attendue applique la méthode vue en formation (cas ${i}).`,
});

export const QUIZ_POSITIONNEMENT: Quiz = {
  consigne: "Répondez sans chercher : ce quiz sert à adapter la formation à votre niveau.",
  questions: Array.from({ length: 10 }, (_, i) => question(i + 1, i % 4, i < 5 ? "comprendre" : "appliquer")),
};

export const QUIZ_ACQUIS: Quiz = {
  consigne: "Ce quiz évalue les acquis de la formation. Une seule bonne réponse par question.",
  questions: Array.from({ length: 6 }, (_, i) => question(i + 1, (i % 3) + 1, i % 2 ? "appliquer" : "comprendre")),
};

export function sortieType(type: string, code: string): unknown {
  if (type === "deroule") return DEROULE_IA300;
  if (type === "quiz_positionnement") return QUIZ_POSITIONNEMENT;
  if (type === "quiz_acquis") return QUIZ_ACQUIS;
  return texteEtape(code);
}
