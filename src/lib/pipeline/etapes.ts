/**
 * Les 16 étapes du pipeline de conception (PROMPT4 → PROMPT19).
 *
 * L'ordre, le cadre théorique et le type de sortie sont fixés ici. La consigne et le modèle
 * sont modifiables par l'admin (table `pipeline_prompts`) : tant qu'aucun texte définitif n'y
 * est enregistré, l'étape utilise la consigne brouillon ci-dessous.
 */

export type TypeSortie = "texte" | "deroule" | "quiz_positionnement" | "quiz_acquis";
export type UsageModele = "conception" | "courant";

export type DefinitionEtape = {
  code: string;
  ordre: number;
  titre: string;
  cadre: string;
  type_sortie: TypeSortie;
  usage_defaut: UsageModele;
  brouillon: string;
};

const d = (
  n: number,
  titre: string,
  cadre: string,
  type_sortie: TypeSortie,
  usage_defaut: UsageModele,
  brouillon: string,
): DefinitionEtape => ({ code: `PROMPT${n}`, ordre: n, titre, cadre, type_sortie, usage_defaut, brouillon });

export const ETAPES: readonly DefinitionEtape[] = [
  d(4, "Analyse du besoin et du public", "Analyse de la demande", "texte", "conception",
    `À partir de la fiche, décris le besoin de formation auquel elle répond : situations professionnelles de départ, difficultés rencontrées, enjeux pour l’entreprise (performance, réglementation, transition). Caractérise le public (métiers, niveau d’expérience, hétérogénéité probable, contraintes de disponibilité). Signale les hypothèses que l’équipe doit valider avec le terrain.`),
  d(5, "Situations professionnelles cibles", "Rétro-ingénierie", "texte", "conception",
    `Pars du résultat attendu sur le terrain et remonte vers la formation (rétro-ingénierie). Décris 3 à 5 situations professionnelles cibles que le participant devra maîtriser après la formation : contexte, tâche, ressources disponibles, résultat observable. Pour chacune, précise ce qui distingue un débutant d’une personne compétente.`),
  d(6, "Objectifs opérationnels", "Mager", "texte", "conception",
    `Rédige les objectifs opérationnels selon Mager, à partir des situations cibles : pour chacun, la performance (verbe d’action observable), les conditions de réalisation (outils, données, durée) et le critère de réussite mesurable. Vérifie qu’ils couvrent les objectifs pédagogiques de la fiche ; signale tout objectif de la fiche qui n’est pas observable ou mesurable et propose une reformulation.`),
  d(7, "Niveaux taxonomiques", "Bloom (révisée)", "texte", "conception",
    `Classe chaque objectif opérationnel dans la taxonomie de Bloom révisée (mémoriser, comprendre, appliquer, analyser, évaluer, créer). Vérifie la progression d’ensemble : la formation doit amener au moins un objectif au niveau « appliquer » ou au-delà, en cohérence avec la promesse d’opérationnalité de la signature ESME. Indique les verbes à changer si le niveau visé n’est pas le bon.`),
  d(8, "Alignement constructif", "Biggs", "texte", "conception",
    `Construis la matrice d’alignement constructif de Biggs : pour chaque objectif opérationnel, l’activité d’apprentissage qui le fait atteindre et la modalité d’évaluation qui permet de le constater, au même niveau taxonomique. Signale tout désalignement (activité trop passive pour le niveau visé, évaluation qui mesure autre chose que l’objectif).`),
  d(9, "Architecture en modules", "Séquençage", "texte", "conception",
    `Découpe la formation en modules d’une demi-journée (3 h 30), en respectant la durée totale de la fiche (7 heures par jour). Pour chaque module : titre, objectifs visés, enchaînement logique avec le précédent. Prévois une intersession entre les demi-journées quand elle sert l’ancrage (mise en pratique, lecture, préparation d’un cas). Reprends les séquences de la fiche et explique les écarts éventuels.`),
  d(10, "Capter et orienter l’attention", "Dehaene – pilier 1 : attention", "texte", "conception",
    `Pour chaque module, propose l’accroche d’ouverture (cas réel, question, problème terrain) et la façon d’orienter l’attention sur l’essentiel : annonce explicite de ce qu’on va apprendre et pourquoi, réduction des distractions, un message clé par séquence. Reste concret et réaliste pour un formateur expert du domaine.`),
  d(11, "Engagement actif", "Dehaene – pilier 2 : engagement actif", "texte", "conception",
    `Pour chaque module, décris les activités où le participant produit quelque chose (étude de cas, mise en situation, atelier, simulation, résolution de problème) : consigne, durée, organisation (seul, binôme, sous-groupe), production attendue. Au moins la moitié du temps de chaque module doit être en activité. Aucune activité ne doit exiger un plateau technique (sauf fabrication additive) : sinon, indique « via partenaire / site employeur ».`),
  d(12, "Retour d’information", "Dehaene – pilier 3 : retour sur l’erreur", "texte", "conception",
    `Pour chaque activité, prévois le retour d’information : comment le participant sait vite s’il a réussi, comment les erreurs sont exploitées sans être sanctionnées (correction collective, grille, comparaison à un corrigé d’expert, débriefing). Indique les erreurs fréquentes attendues sur ce sujet et la façon de les traiter.`),
  d(13, "Consolidation", "Dehaene – pilier 4 : consolidation", "texte", "conception",
    `Organise la consolidation : rappels espacés en début de module, synthèse par les participants, activité d’intersession, fiche réflexe ou outil remis, plan d’action individuel en fin de formation. Précise ce qui est fait pendant la formation et ce qui est proposé après (J+30 par exemple).`),
  d(14, "Ressources et moyens techniques", "Logistique pédagogique", "texte", "courant",
    `Liste les ressources pédagogiques et moyens techniques par module : supports, cas, jeux de données, logiciels, matériel de salle, accès réseau. Rappelle qu’ESME Executive Education ne dispose pas de plateau technique hors fabrication additive : tout besoin d’équipement spécifique est réalisé « via partenaire / site employeur ». Signale les ressources à créer et celles qui existent déjà.`),
  d(15, "Déroulé pédagogique détaillé", "Déroulé type ESME", "deroule", "conception",
    `Rédige le déroulé pédagogique détaillé au format type ESME, en t’appuyant sur toutes les étapes précédentes. Premier bloc : « JOUR J - 3 jours » avec le quiz de test de positionnement. Puis un bloc par demi-journée (« Jour 1 - Module 1 (1ère demi-journée) », etc.), et un bloc « INTERSESSION » entre les demi-journées quand une activité est prévue. Chaque ligne : horaire (ex. « 09h00 - 09h45 »), durée en heures, objectif pédagogique général, sous-objectifs opérationnels, méthodes et activités, contenus, ressources et moyens techniques, modalité de suivi et d’évaluation. Chaque séquence est assez détaillée pour qu’un formateur l’anime et qu’un concepteur en tire un cours sans rien deviner : les contenus listent les notions réellement enseignées (une par ligne : définition, règle, méthode ou étapes, exemple du métier, erreur fréquente), jamais un intitulé creux comme « Points clés » ou « Mise en pratique » ; les méthodes donnent la consigne exacte de chaque activité (données fournies, organisation, durée, production attendue, correction). Le total des durées des modules est exactement la durée de la formation en heures. Le dernier module se termine par l’évaluation des acquis (quiz) et l’évaluation de satisfaction.`),
  d(16, "Quiz de positionnement", "Évaluation diagnostique", "quiz_positionnement", "courant",
    `Rédige le quiz de positionnement envoyé à J-3 : 10 questions à choix multiple (4 propositions, une seule bonne réponse) qui situent le niveau de départ sur les prérequis et sur chaque objectif pédagogique de la fiche. Les questions vont du plus simple au plus avancé. Pour chaque question, indique l’objectif pédagogique visé (numéro dans la fiche, 0 pour un prérequis), le niveau de Bloom et une courte explication de la bonne réponse.`),
  d(17, "Quiz d’évaluation des acquis", "Évaluation sommative", "quiz_acquis", "courant",
    `Rédige le quiz d’évaluation des acquis passé en fin de formation : au moins 2 questions par objectif pédagogique de la fiche (4 propositions, une seule bonne réponse), en privilégiant des mises en situation courtes plutôt que des questions de définition. Au moins un tiers des questions doit être au niveau « appliquer » ou au-delà. Pour chaque question : objectif visé (numéro dans la fiche), niveau de Bloom, explication de la bonne réponse. Varie la position de la bonne réponse.`),
  d(18, "Conformité qualité", "Qualiopi", "texte", "courant",
    `Vérifie la conception au regard des exigences qualité (Qualiopi) : objectifs opérationnels et évaluables, adaptation au public et prérequis vérifiés par le positionnement, modalités d’évaluation des acquis, accessibilité aux personnes en situation de handicap (référente handicap : Aude Bosvieux), mention du NDA 11941432494, moyens techniques et d’encadrement. Liste ce qui est conforme et ce qui manque, sans inventer de procédure qui n’existe pas.`),
  d(19, "Retour sur la fiche", "Rétro-ingénierie finale", "texte", "conception",
    `Compare la fiche programme au déroulé et aux quiz produits. Liste les écarts (objectifs, durée, séquences, méthodes, public, prérequis) et propose, section par section, les modifications à apporter à la fiche pour qu’elle reflète fidèlement la formation conçue. Ne réécris que ce qui doit changer.`),
];

export const CODES_ETAPES = ETAPES.map((e) => e.code);

export function etape(code: string): DefinitionEtape | undefined {
  return ETAPES.find((e) => e.code === code);
}

/** Étapes dont la sortie est structurée (déroulé, quiz) plutôt qu'un texte d'analyse. */
export const ETAPE_DEROULE = "PROMPT15";
export const ETAPE_QUIZ_POSITIONNEMENT = "PROMPT16";
export const ETAPE_QUIZ_ACQUIS = "PROMPT17";

export const LIBELLES_STATUT_ETAPE: Record<string, string> = {
  a_faire: "À faire",
  en_cours: "En cours",
  termine: "Terminée",
  obsolete: "À relancer",
  erreur: "En erreur",
};
