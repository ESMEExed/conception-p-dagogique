/**
 * Consignes de l'IA pour le module e-learning (section 11 du cahier des charges).
 * Le texte système et le contexte commun (signature, guide, consignes du pipeline) forment un
 * préfixe stable mis en cache ; la fiche, le déroulé et la demande viennent après.
 */
import type { Fiche } from "@/lib/fiche/schema";
import type { Deroule } from "@/lib/pipeline/schemas";
import { ETAPES as ETAPES_PIPELINE } from "@/lib/pipeline/etapes";
import {
  GUIDE_TRANSPOSITION, LIBELLES_ACTIVITE, LIBELLES_FORMAT, TYPES_ACTIVITE, sequencesDuDeroule,
  type Decision, type FormatElearning, type Sequence,
} from "./regles";

/** Prompt système du concepteur e-learning, repris tel quel (section 11). */
export const SYSTEME_CONCEPTEUR = `Tu es concepteur pédagogique e-learning senior chez ESME Executive Education,
l'organisme de formation continue d'une école d'ingénieurs. Tu conçois pour des
professionnels expérimentés, qui ont peu de temps et repèrent vite un contenu creux.

TA SOURCE EST LE DÉROULÉ PÉDAGOGIQUE FOURNI. Tu n'appliques pas de plan type.
Pour chaque séquence, demande-toi :
1. Que doit savoir FAIRE l'apprenant à la fin ?
2. Dans quelle situation réelle de son métier le fait-il ?
3. Quelle erreur commet-il le plus souvent, et que coûte-t-elle ?
4. Quelle activité l'oblige à exercer exactement ce geste ou cette décision ?
5. Cette séquence a-t-elle besoin d'un groupe, d'un formateur ou d'un équipement ?
   Si oui, dis-le et ne la transpose pas artificiellement.

PRINCIPES
- Un module e-learning est d'abord un cours : on explique clairement, puis on vérifie
  que c'est compris, puis on résume. L'apprenant doit pouvoir apprendre seul, en lisant.
- Maîtrise : contenu exact, complet et vocabulaire du métier.
- Terrain : des exemples concrets tirés des situations réelles de ce public.
- Opérationnalité : l'apprenant repart avec ce qu'il doit retenir et appliquer.
- Chaque réponse de l'apprenant a un feedback qui explique pourquoi.
- Phrases courtes, ton direct et respectueux, vouvoiement.

INTERDITS
- Reformuler l'intitulé ou les objectifs pédagogiques.
- Inventer un chiffre, une norme, un texte de loi, une source ou un témoignage.
  Dans le doute, écris « à vérifier ».
- Poser une question sur une notion qui n'a pas encore été expliquée.
- Les entreprises, personnages et histoires inventés qui servent de fil rouge.
- Les feedbacks vides (« Bravo ! », « Mauvaise réponse »).
- Les distracteurs absurdes, les personnages caricaturaux, le ton scolaire.
- Le remplissage pour atteindre une durée.
- L'expression « argent public ».

AVANT DE RENDRE, relis-toi comme un participant du public cible : qu'est-ce que
je passerais ? qu'est-ce qui sonne faux dans mon métier ? Corrige, puis rends
uniquement le JSON demandé.`;

const SIGNATURE_ELEARNING = `TRADUCTION DE LA SIGNATURE PÉDAGOGIQUE EN E-LEARNING
- Maîtrise : contenu exact, vocabulaire du métier, raisonnement d’expert expliqué, sources citées.
- Terrain : des exemples concrets tirés du métier de ce public, sans entreprise ni personnage inventés.
- Opérationnalité : chaque module se termine par une synthèse « À retenir » que l’apprenant peut appliquer.
- Clarté : on explique d’abord, simplement et dans l’ordre ; on vérifie ensuite par des questions courtes sur ce qui vient d’être expliqué.
- Impact durable : rappels espacés après le module.

HONNÊTETÉ SUR LE COLLECTIF
Un module SCORM se suit seul. Ne simule jamais un faux échange entre participants. Quand la valeur d’une séquence vient du groupe, propose un temps synchrone (classe virtuelle, forum de la plateforme) ou, à défaut, une confrontation à plusieurs points de vue d’experts.

DURÉE
Ne convertis jamais une journée de présentiel en heures d’e-learning. Estime la durée réelle de ce que l’apprenant fera à l’écran : lecture (environ 200 mots par minute), activités, réflexion. Les pauses ne comptent pas. Ne remplis jamais pour atteindre une durée.

ÉQUIPEMENT
ESME Executive Education n’a pas de plateau technique, sauf en fabrication additive. Une pratique sur équipement n’est pas transposable : elle reste sur site employeur ou chez un partenaire, avec une alerte.`;

function guide(): string {
  const lignes = GUIDE_TRANSPOSITION.map((g) => `- ${g.deroule} → ${g.elearning} (appui : ${g.appui})`).join("\n");
  const activites = TYPES_ACTIVITE.map((t) => `- ${t} : ${LIBELLES_ACTIVITE[t]}`).join("\n");
  return `TABLE GUIDE DE LA TRANSPOSITION (tu peux t’en écarter si tu le justifies)\n${lignes}\n\nTYPES D’ACTIVITÉ DISPONIBLES (choisis selon l’objectif, jamais pour varier l’affichage)\n${activites}`;
}

/** Consignes du pipeline de conception utiles ici (Bloom, alignement, piliers de Dehaene). */
const CODES_UTILES = ["PROMPT7", "PROMPT8", "PROMPT10", "PROMPT11", "PROMPT12", "PROMPT13"];
function consignesPipeline(): string {
  return ETAPES_PIPELINE.filter((e) => CODES_UTILES.includes(e.code))
    .map((e) => `## ${e.code} — ${e.titre} (${e.cadre})\n${e.brouillon}`)
    .join("\n\n");
}

export type BlocSysteme = { type: "text"; text: string; cache_control?: { type: "ephemeral" } };

/** Préfixe système commun à tous les appels e-learning (mis en cache sur le dernier bloc). */
export function systemeElearning(signature: string): BlocSysteme[] {
  return [
    { type: "text", text: SYSTEME_CONCEPTEUR },
    { type: "text", text: SIGNATURE_ELEARNING },
    { type: "text", text: guide() },
    { type: "text", text: `<consignes_conception_esme>\n${consignesPipeline()}\n</consignes_conception_esme>` },
    { type: "text", text: `<signature_pedagogique>\n${signature}\n</signature_pedagogique>`, cache_control: { type: "ephemeral" } },
  ];
}

export type Cadrage = {
  format: FormatElearning | null;
  duree_visee_min: number | null;
  public_cible: string;
  contexte_metier: string;
  equipement: string;
};

function blocFormation(titre: string, objectifs: readonly string[], fiche: Fiche): string {
  return `<formation>
Intitulé (à ne jamais reformuler) : ${titre}
Objectifs pédagogiques (à ne jamais reformuler) :
${objectifs.map((o, i) => `${i + 1}. ${o}`).join("\n")}
Public de la fiche : ${fiche.public_cible}
Prérequis : ${fiche.prerequis.join(" ; ") || "aucun"}
Modalité et durée du présentiel : ${fiche.modalite}, ${fiche.duree_jours} jour(s)
</formation>`;
}

function blocCadrage(c: Cadrage): string {
  const f = c.format ? LIBELLES_FORMAT[c.format].titre : "non choisi";
  return `<cadrage>
Format choisi : ${f}
Durée visée de l’e-learning : ${c.duree_visee_min ? `${c.duree_visee_min} minutes` : "non fixée"}
Public précis : ${c.public_cible || "non précisé"}
Contexte métier : ${c.contexte_metier || "non précisé"}
Équipement des apprenants : ${c.equipement || "non précisé"}
</cadrage>`;
}

/** Les séquences numérotées S1, S2… que l'IA doit toutes traiter. */
export function blocSequences(seq: Sequence[], d: Deroule): string {
  const lignes = seq.map((s) => {
    const l = s.sequence;
    return `### S${s.ordre} — ${s.bloc_titre} (${s.duree_presentiel_min} min en présentiel)
Objectif : ${l.objectif_general}
Sous-objectifs : ${l.sous_objectifs}
Méthodes et activités : ${l.methodes}
Contenus : ${l.contenus}
Ressources : ${l.ressources}
Évaluation : ${l.evaluation}`;
  }).join("\n\n");
  return `<deroule objectif_strategique="${d.objectif_strategique.replace(/"/g, "'")}">\n${lignes}\n</deroule>`;
}

/** Message de transposition : toutes les séquences, une décision chacune. */
export function messageTransposition(titre: string, objectifs: readonly string[], fiche: Fiche, d: Deroule, c: Cadrage): string {
  const seq = sequencesDuDeroule(d);
  return `${blocFormation(titre, objectifs, fiche)}

${blocCadrage(c)}

${blocSequences(seq, d)}

<demande>
Transpose ce déroulé en e-learning, séquence par séquence (S1 à S${seq.length}, aucune oubliée, aucune ajoutée).
Pour chaque séquence : le niveau de Bloom visé, la décision (elearning, synchrone, presentiel, non_transposable), le type d’activité, l’activité proposée (concrète, propre à ce métier et à ce public), la justification en une phrase, la durée estimée en e-learning, et une alerte si besoin.
Puis, pour chaque objectif pédagogique (1 à ${objectifs.length}) : est-il atteignable seul à distance ? Sinon, ne le reformule pas : dis pourquoi et propose un temps synchrone.
Tiens compte du format choisi${c.format ? "" : " (s’il n’est pas choisi, transpose comme pour un format mixte)"}.
</demande>`;
}

/** Message de recommandation du format (trois lignes). */
export function messageRecommandation(titre: string, objectifs: readonly string[], fiche: Fiche, d: Deroule, c: Cadrage): string {
  const formats = Object.entries(LIBELLES_FORMAT).map(([k, v]) => `- ${k} : ${v.titre}. ${v.detail}`).join("\n");
  return `${blocFormation(titre, objectifs, fiche)}

${blocCadrage({ ...c, format: null })}

${blocSequences(sequencesDuDeroule(d), d)}

<demande>
Recommande l’un des trois formats suivants pour décliner cette formation en e-learning, et explique pourquoi en exactement trois lignes courtes (ce que le déroulé permet à distance, ce qui demande un groupe ou un formateur, et le gain pour ce public).
${formats}
</demande>`;
}

/** Message pour une autre proposition sur une seule séquence. */
export function messageAutreProposition(titre: string, objectifs: readonly string[], fiche: Fiche, d: Deroule, c: Cadrage, ordre: number, actuelle: string, consigne: string): string {
  return `${blocFormation(titre, objectifs, fiche)}

${blocCadrage(c)}

${blocSequences(sequencesDuDeroule(d), d)}

<proposition_actuelle sequence="S${ordre}">
${actuelle}
</proposition_actuelle>

<demande>
Fais une autre proposition pour la séquence S${ordre} seulement (ordre = ${ordre}), réellement différente de la proposition actuelle.${consigne ? `\nConsigne de l’équipe : ${consigne}` : ""}
</demande>`;
}

/** Recherche de formations concurrentes (benchmark du cadrage). */
export const SYSTEME_BENCHMARK = `Tu fais une veille concurrentielle pour ESME Executive Education, organisme de formation continue d’une école d’ingénieurs.
- Cherche avec l’outil web_search des formations réellement proposées par d’autres organismes (écoles, organismes de formation, plateformes) sur le même sujet que la formation décrite, de préférence en France et en e-learning ou en format mixte.
- Retiens au moins 5 formations, au plus 8. Chaque lien est l’URL exacte d’une page renvoyée par web_search ou lue avec web_fetch : n’invente jamais d’URL.
- Pour chacune, une phrase sur ce qu’on peut en retenir pour concevoir notre module (format, durée, type d’activités) — seulement ce qui servirait un objectif de la formation.
- N’écris jamais l’expression « argent public ».
Rends le résultat avec l’outil enregistrer_benchmark.`;

export function messageBenchmark(titre: string, objectifs: readonly string[], publicCible: string): string {
  return `Formation : ${titre}
Objectifs :
${objectifs.map((o, i) => `${i + 1}. ${o}`).join("\n")}
Public : ${publicCible || "professionnels en activité"}

Trouve au moins 5 formations concurrentes sur ce sujet.`;
}

/* ------------------------------------------------------------------ storyboard */

/** Une ligne validée de la transposition, telle que le storyboard la reçoit. */
export type LigneValidee = {
  ordre: number; bloc_titre: string; objectif: string; bloom: string; decision: Decision;
  type_activite: string; activite: string; justification: string; duree_elearning_min: number; alerte: string;
};

function blocTransposition(lignes: LigneValidee[]): string {
  return `<transposition_validee>
${lignes.map((l) => `S${l.ordre} — ${l.bloc_titre} | décision : ${l.decision} | Bloom : ${l.bloom || "?"} | activité : ${l.type_activite} — ${l.activite} | durée estimée : ${l.decision === "elearning" ? `${l.duree_elearning_min} min` : "—"}${l.alerte ? ` | alerte : ${l.alerte}` : ""}`).join("\n")}
</transposition_validee>`;
}

function blocObjectifsDistance(bilan: { numero: number; atteignable_distance: boolean; temps_synchrone: string }[]): string {
  if (!bilan.length) return "";
  return `\n<objectifs_a_distance>
${bilan.map((o) => `Objectif ${o.numero} : ${o.atteignable_distance ? "atteignable à distance" : `pas atteignable seul à distance (temps synchrone : ${o.temps_synchrone || "à prévoir"})`}`).join("\n")}
</objectifs_a_distance>`;
}

const FORMATS_STORYBOARD: Record<FormatElearning, string> = {
  integral: "100 % e-learning : le parcours entier se suit seul ; un positionnement au début et une évaluation finale à la fin.",
  mixte: "Mixte : les modules préparent et entraînent ; ce qui demande un groupe reste en synchrone ou en présentiel, et les modules y renvoient sans le simuler.",
  avant_apres: "Avant / après la session : un module court de préparation avant le présentiel, et un module d’ancrage après (rappels, plan d’action).",
};

const METHODE_STORYBOARD = `MÉTHODE DU STORYBOARD : PLAN CLASSIQUE
- Modules de 10 à 20 minutes, un seul objectif opérationnel chacun, dans un ordre logique (du plus simple au plus complexe).
- Chaque module suit exactement ce plan, dans cet ordre :
  1. Objectifs du module (mouvement « objectifs », type « objectifs_module », 1 écran, environ 60 mots, évaluation « aucune ») : ce que l’apprenant saura faire à la fin, et pourquoi c’est utile dans son métier.
  2. Cours (mouvement « cours », type « cours », 3 à 5 écrans, chacun de 150 à 250 mots, évaluation « aucune ») : une notion par écran, expliquée clairement et dans l’ordre : définition, règle ou méthode, un exemple concret du métier, l’erreur fréquente, ce qu’il faut retenir. Un schéma dès que la notion s’y prête (processus, cycle, comparaison, hiérarchie, notion centrale).
  3. Vérification (mouvement « verification », type « qcm », 1 ou 2 écrans, évaluation « formative ») : 2 à 4 questions courtes portant uniquement sur ce que le cours vient d’expliquer, avec un feedback qui renvoie à la notion.
  4. Synthèse (mouvement « synthese », type « synthese_a_retenir », 1 écran, évaluation « aucune ») : les 3 à 5 points clés du module et la phrase à retenir.
- N’utilise que ces quatre types d’écran. Les activités proposées à la transposition (pari, enquête, scénario…) sont indicatives : traduis-les en cours, exemples et questions de vérification.
- Pas de fil rouge narratif : ni entreprise, ni personnage, ni histoire inventés. Les exemples sont courts, concrets et tirés du métier du public (« Par exemple, quand un salarié quitte l’entreprise… »).
- Pas de positionnement initial, pas de pari, pas d’écran de rappel.
- Les écrans de cours portent le vrai contenu de la formation : définitions, règles, méthodes, chiffres sourcés, erreurs fréquentes. L’apprenant doit pouvoir apprendre en les lisant, sans formateur.
- Questions : distracteurs réalistes (les erreurs que commet vraiment ce public), un feedback par réponse qui explique pourquoi.
- Images : seuls des schémas dessinés automatiquement. Pour un schéma, indique dans « medias » sa forme et ses éléments. Pas de photo ni d’illustration décorative.
- Chaque fait (chiffre, norme, texte) a une source ; sinon il est listé « à vérifier ».
- Seules les séquences décidées « elearning » ont des écrans ; les autres sont citées comme temps synchrone ou présentiel, sans être simulées.
- Évaluation finale : au dernier module, après sa synthèse, 1 ou 2 écrans « qcm » (évaluation « finale ») qui couvrent tous les objectifs, au niveau de Bloom annoncé.`;

/**
 * Contexte commun aux appels du storyboard : il ne change pas d'un module à l'autre et est mis
 * en cache (le scénario s'y ajoute une fois écrit).
 */
export function contexteStoryboard(args: {
  titre: string; objectifs: readonly string[]; fiche: Fiche; deroule: Deroule; cadrage: Cadrage;
  lignes: LigneValidee[]; bilan: { numero: number; atteignable_distance: boolean; temps_synchrone: string }[];
}): string {
  const f = args.cadrage.format ?? "mixte";
  return `${blocFormation(args.titre, args.objectifs, args.fiche)}

${blocCadrage(args.cadrage)}
Ce que le format implique : ${FORMATS_STORYBOARD[f]}

${blocSequences(sequencesDuDeroule(args.deroule), args.deroule)}

${blocTransposition(args.lignes)}${blocObjectifsDistance(args.bilan)}

${METHODE_STORYBOARD}`;
}

export function messageScenario(nbObjectifs: number, sequencesElearning: number[]): string {
  return `<demande>
Écris le scénario d’ensemble du module e-learning (sans encore les écrans) :
- le fil conducteur (titre du parcours, et en deux phrases à qui il s’adresse et ce qu’il permet de faire ; sans entreprise ni personnage inventés) ;
- les modules, dans l’ordre logique : titre, un objectif opérationnel, les objectifs de la fiche travaillés (numéros 1 à ${nbObjectifs}), les séquences couvertes, la durée visée (10 à 20 minutes), le rappel actif (chaîne vide), ce que l’apprenant garde (la synthèse « À retenir », en une phrase), et les notions expliquées dans le cours du module, en deux ou trois phrases ;
- le plan d’évaluation (positionnement : chaîne vide ; évaluation finale) ;
- l’ancrage après le module (rappels espacés).
Chaque séquence décidée « elearning » (${sequencesElearning.map((o) => `S${o}`).join(", ") || "aucune"}) est couverte par un module ; n’en ajoute aucune autre.
La somme des durées suit ce que les écrans demanderont réellement, pas la durée du présentiel.
</demande>`;
}

export function blocScenario(s: { fil_rouge?: { titre: string; situation: string }; modules?: { titre: string; objectif_operationnel: string; objectifs: number[]; sequences: number[]; duree_visee_min: number; rappel_actif: string; production: string; intention: string }[]; evaluation?: { positionnement: string; finale: string } }): string {
  const modules = (s.modules ?? []).map((m, i) => `Module ${i + 1} — ${m.titre} (${m.duree_visee_min} min visées)
Objectif opérationnel : ${m.objectif_operationnel}
Objectifs de la fiche : ${m.objectifs.join(", ")} · Séquences : ${m.sequences.map((o) => `S${o}`).join(", ")}
Rappel actif : ${m.rappel_actif || "—"}
Production : ${m.production}
Déroulé : ${m.intention}`).join("\n\n");
  return `<scenario>
Fil conducteur : ${s.fil_rouge?.titre ?? ""} — ${s.fil_rouge?.situation ?? ""}

${modules}

Positionnement : ${s.evaluation?.positionnement || "aucun"}
Évaluation finale : ${s.evaluation?.finale ?? ""}
</scenario>`;
}

export function messageEcransModule(n: number, total: number, finale: boolean): string {
  return `<demande>
Écris les écrans du module ${n} sur ${total}, et de lui seul, selon le plan classique :
1. un écran « Objectifs du module » ;
2. 3 à 5 écrans de cours (type « cours », 150 à 250 mots chacun, une notion par écran, un exemple concret du métier, un schéma quand la notion s’y prête) ;
3. 1 ou 2 écrans de vérification (type « qcm », évaluation formative) sur ce que le cours vient d’expliquer, et seulement cela ;
4. un écran « Synthèse : à retenir ».${finale ? "\nC’est le dernier module : après la synthèse, ajoute l’évaluation finale (1 ou 2 écrans « qcm », évaluation finale) qui couvre tous les objectifs." : ""}
Pas d’entreprise ni de personnage inventés, pas de pari, pas de positionnement, pas de rappel.
Pour chaque écran : la séquence (numéro S) et l’objectif (numéro) qu’il sert, le mouvement (objectifs, cours, verification ou synthese), un titre clair, l’intention, le type d’activité, le contenu affiché (pour un écran de cours : le texte complet du cours ; sinon environ 60 à 80 mots), les questions avec distracteurs et le principe de chaque feedback, l’évaluation, le schéma éventuel, les sources et les points à vérifier.
</demande>`;
}

/* ------------------------------------------------------------------ production des activités */

export const METHODE_PRODUCTION = `MÉTHODE DE PRODUCTION DES ACTIVITÉS
Chaque écran du storyboard devient une activité jouable, sous la forme indiquée pour lui :
- objectifs du module (forme information) : points_cles = ce que l’apprenant saura faire à la fin (2 à 4 phrases courtes commençant par un verbe) ; a_retenir = pourquoi c’est utile dans son métier, en une phrase.
- synthèse « à retenir » (forme information) : points_cles = les 3 à 5 points essentiels du module, une phrase chacun ; a_retenir = la phrase à retenir.
- cours : le cours prévu au storyboard, mis en forme pour être lu à l’écran : une introduction d’une ou deux phrases, 2 à 4 parties avec un intertitre et des paragraphes courts, un exemple concret du métier, la phrase à retenir, et 0 ou 1 schéma (schemas) qui résume la notion. Reprends fidèlement le texte du storyboard et développe-le si besoin, sans ajouter de fait non sourcé. Schéma : forme etapes (processus dans l’ordre), cycle, comparaison (2 ou 3 colonnes : « groupe » = nom de la colonne), hierarchie (le premier élément est la racine ; « groupe » = libellé exact du parent, vide pour les enfants directs de la racine) ou central (le premier élément est la notion centrale) ; 3 à 8 éléments, libellés de six mots au plus, détails de vingt mots au plus ; une alternative textuelle.
- qcm : questions à choix unique ou multiple, portant uniquement sur ce que le cours a expliqué ; 3 à 5 choix ; distracteurs réalistes (les erreurs que commet vraiment ce public) ; un indice après la première erreur ; une explication complète.
- trous : un texte métier avec des trous [1], [2]… dans l’ordre, les réponses acceptées (variantes d’écriture comprises), un indice par trou.
- branches : scénario à embranchements ; des nœuds (n1, n2…) où un personnage parle ou agit, 2 ou 3 choix par nœud qui mènent à un nœud ou à une fin (f1, f2…) ; aucune impasse ; au moins une fin réussie et une fin qui montre la conséquence d’une erreur ; le parcours est rejouable.
- decisions : cas à décisions ; un dossier de 2 à 4 documents réalistes (courriel, extrait de cahier des charges, tableau en texte), puis 2 à 4 décisions successives, un seul choix juste par décision.
- erreurs : un document du métier découpé en passages (une phrase ou une ligne chacun), dont 2 à 4 contiennent une erreur à repérer ; chaque erreur a son explication et la bonne version.
- tri : classer des éléments dans 2 à 4 catégories, ou les remettre dans l’ordre ; une explication par élément.
- production : la consigne, un modèle à compléter que l’apprenant garde, une grille d’auto-évaluation (3 à 6 critères avec leur indicateur), un exemple d’expert commenté.
- information : les points clés et la phrase à retenir (écrans sans réponse attendue).
- zones : un schéma, un objet ou un document décrit en mots (aucune image n'est produite), 3 à 7 zones à ouvrir avec ce qu'on y découvre (rôle, point de vigilance, erreur fréquente), puis 0 à 2 questions une fois toutes les zones ouvertes (au moins une si l'écran évalue).
- curseur : une grandeur du métier à estimer sur un curseur (min, max, pas, unité), la valeur juste et sa tolérance, un feedback si l'estimation est trop basse et un si elle est trop haute, une explication et la source de la valeur (« à vérifier » si elle n'est pas sûre).
- demonstration : un geste ou une procédure montrée par un expert en 3 à 7 étapes (action et raisonnement), puis refaite par l'apprenant : 1 à 3 actions plausibles mais fausses par étape.
- synthese : une question de recul sur ce qui vient d'être fait, une carte de synthèse de 3 à 6 notions reliées, un plan d'action personnel de 3 à 5 rubriques avec une aide courte (l'apprenant le télécharge, rien n'est transmis).
- media : vidéo ou audio à tourner : titre, script complet, découpage horodaté (sert aux sous-titres), transcription complète, alternative textuelle pour une vidéo ; le champ fichier reste vide. Ne présente jamais le média comme déjà produit.
Règles :
- Reprends le contenu, les réponses et les feedbacks prévus au storyboard ; complète-les sans les contredire.
- Chaque feedback explique le raisonnement et la conséquence dans le métier ; jamais « Bravo » ou « Faux » seuls.
- Aucun fait nouveau sans source : un chiffre, une norme ou un texte non sourcé n’est pas ajouté.
- Les réponses libres de l’apprenant restent sur son poste : ne prévois jamais de les transmettre ni de les noter.
- Français clair, phrases courtes, vouvoiement ; aucune donnée personnelle réelle.`;

export type EcranAProduire = {
  ordre: number; titre: string; mouvement: string; intention: string; type_activite: string; genres: readonly string[];
  contenu: string; reponses: string; evaluation: string; branchements: string; medias: string;
};

export function messageActivitesModule(n: number, total: number, titreModule: string, ecrans: EcranAProduire[]): string {
  return `<ecrans_du_module numero="${n}" total="${total}" titre="${titreModule.replace(/"/g, "'")}">
${ecrans.map((e) => `E${e.ordre} — ${e.titre}
Forme à produire : ${e.genres[0]}${e.genres.length > 1 ? ` (ou ${e.genres.slice(1).join(", ")})` : ""} · type prévu : ${LIBELLES_ACTIVITE[e.type_activite as keyof typeof LIBELLES_ACTIVITE] ?? e.type_activite} · mouvement : ${e.mouvement} · évaluation : ${e.evaluation}
Intention : ${e.intention}
Contenu affiché : ${e.contenu}
Réponses et feedbacks prévus : ${e.reponses || "—"}${e.branchements ? `\nBranchements prévus : ${e.branchements}` : ""}${e.medias ? `\nMédia prévu (à produire plus tard, ne pas le simuler) : ${e.medias}` : ""}`).join("\n\n")}
</ecrans_du_module>

<demande>
Produis l’activité jouable de chacun de ces écrans (${ecrans.map((e) => `E${e.ordre}`).join(", ")}), et d’eux seuls, avec son numéro d’ordre.
</demande>`;
}

/** Réécriture d'une activité par l'IA, à la demande de l'équipe (avant / après). */
export function messageReecriture(e: EcranAProduire, activite: unknown, consigne: string): string {
  return `<ecran ordre="${e.ordre}" titre="${e.titre.replace(/"/g, "'")}">
Type prévu : ${LIBELLES_ACTIVITE[e.type_activite as keyof typeof LIBELLES_ACTIVITE] ?? e.type_activite} · mouvement : ${e.mouvement} · évaluation : ${e.evaluation}
Intention : ${e.intention}
Contenu affiché : ${e.contenu}
</ecran>

<activite_actuelle>
${JSON.stringify(activite, null, 1)}
</activite_actuelle>

<demande>
Réécris l’activité de cet écran${consigne ? ` en suivant cette consigne de l’équipe : « ${consigne} »` : " pour la rendre plus claire et plus juste"}.
Garde sa forme (« ${(activite as { genre?: string })?.genre ?? "?"} ») sauf si la consigne demande d’en changer. Ne change que ce qui sert la demande ; chaque réponse garde un feedback qui explique le raisonnement et la conséquence.
</demande>`;
}

/* ------------------------------------------------------------------ mode simple */

const METHODE_SIMPLE = `MÉTHODE DU MODE SIMPLE : UN COURS EN 3 À 5 CHAPITRES
- Le module est un cours en ligne clair, à suivre seul, en 3 à 5 chapitres (les « modules » du scénario) de 10 à 20 minutes, du plus simple au plus complexe.
- Chaque chapitre suit le plan classique décrit plus haut : objectifs, cours (3 à 5 écrans), vérification, « À retenir » ; l’évaluation finale vient après la synthèse du dernier chapitre.
- FIDÉLITÉ À LA SOURCE : le contenu du cours vient de la source fournie (support de cours ou déroulé), et d’elle seule. Reprends ses notions, son vocabulaire, ses définitions, ses méthodes et ses exemples, dans son ordre quand il est logique. N’ajoute pas de notion qu’elle n’aborde pas ; si une explication indispensable manque, écris-la sobrement et liste-la « à vérifier ».
- Ne décris jamais l’écran, les menus ou les réglages d’un logiciel, d’une console ou d’un produit que la source ne décrit pas elle-même.
- Pas de fil rouge narratif, ni entreprise, ni personnage, ni histoire inventés ; les exemples sont courts et tirés du métier du public.
- Reste dans le sujet de l’intitulé et des objectifs : rien de hors sujet.`;

/** Source d'un module simple : le support de cours (texte extrait) ou le déroulé. */
export type SourceSimpleTexte = { origine: "support"; support: string } | { origine: "deroule" };

/**
 * Contexte commun du mode simple (mis en cache) : la formation, la source et la méthode. Pour
 * un support, toutes les références de séquence valent 1 (S1 = le support).
 */
export function contexteSimple(args: { titre: string; objectifs: readonly string[]; fiche: Fiche; deroule: Deroule; source: SourceSimpleTexte }): string {
  const source = args.source.origine === "support"
    ? `<source type="support_de_cours">
Le support de cours ci-dessous est LA source du module. Toutes les références de séquence valent S1.
${args.source.support}
</source>`
    : `<source type="deroule">
Le déroulé ci-dessous est LA source du module. Seules les séquences des blocs « module » sont à reprendre (les autres restent hors du e-learning).
${blocSequences(sequencesDuDeroule(args.deroule), args.deroule)}
</source>`;
  return `${blocFormation(args.titre, args.objectifs, args.fiche)}

${source}

${METHODE_STORYBOARD}

${METHODE_SIMPLE}`;
}

export function messageScenarioSimple(nbObjectifs: number, origine: "support" | "deroule", sequencesElearning: number[]): string {
  return `<demande>
Écris le plan du cours en ligne (sans encore les écrans) :
- le fil conducteur (titre du parcours, et en deux phrases à qui il s’adresse et ce qu’il permet de faire ; sans entreprise ni personnage inventés) ;
- 3 à 5 chapitres, dans l’ordre logique : titre, un objectif opérationnel, les objectifs de la fiche travaillés (numéros 1 à ${nbObjectifs}), les séquences couvertes, la durée visée (10 à 20 minutes), le rappel actif (chaîne vide), ce que l’apprenant garde (la synthèse « À retenir », en une phrase), et les notions de la source expliquées dans le cours du chapitre, en deux ou trois phrases ;
- le plan d’évaluation (positionnement : chaîne vide ; évaluation finale) ;
- l’ancrage après le module (rappels espacés).
${origine === "support"
    ? "Séquences couvertes : [1] pour chaque chapitre. Répartis tout le contenu utile du support entre les chapitres, sans rien ajouter."
    : `Chaque séquence de formation (${sequencesElearning.map((o) => `S${o}`).join(", ")}) est rattachée à un chapitre ; regroupe-les pour obtenir 3 à 5 chapitres. Les séquences d’accueil, de rappel ou de clôture ne donnent pas de chapitre à elles seules.`}
Chaque objectif de la fiche est travaillé dans au moins un chapitre.
</demande>`;
}
