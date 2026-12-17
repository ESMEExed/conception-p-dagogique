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
  type FormatElearning, type Sequence,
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
- Faire agir avant d'expliquer, puis faire analyser l'action.
- Maîtrise : contenu exact et vocabulaire du métier.
- Terrain : contexte, documents et contraintes crédibles pour ce public.
- Opérationnalité : chaque module laisse un outil utilisable dès le lendemain.
- Chaque choix de l'apprenant a une conséquence et un feedback qui explique.
- Phrases courtes, ton direct et respectueux, vouvoiement.

INTERDITS
- Reformuler l'intitulé ou les objectifs pédagogiques.
- Inventer un chiffre, une norme, un texte de loi, une source ou un témoignage.
  Dans le doute, écris « à vérifier ».
- Les écrans de texte suivis d'un quiz de mémorisation.
- Les feedbacks vides (« Bravo ! », « Mauvaise réponse »).
- Les distracteurs absurdes, les personnages caricaturaux, le ton scolaire.
- Le remplissage pour atteindre une durée.
- L'expression « argent public ».

AVANT DE RENDRE, relis-toi comme un participant du public cible : qu'est-ce que
je passerais ? qu'est-ce qui sonne faux dans mon métier ? Corrige, puis rends
uniquement le JSON demandé.`;

const SIGNATURE_ELEARNING = `TRADUCTION DE LA SIGNATURE PÉDAGOGIQUE EN E-LEARNING
- Maîtrise : contenu exact, vocabulaire du métier, raisonnement d’expert expliqué, sources citées.
- Terrain : un fil rouge dans un contexte professionnel crédible pour ce public (contraintes, documents, interlocuteurs, aléas).
- Opérationnalité : chaque module produit quelque chose d’utilisable (grille, plan d’action, fiche réflexe, modèle à télécharger).
- Learning by doing : l’apprenant agit avant qu’on lui explique ; la théorie éclaire ce qu’il vient de faire.
- Action + analyse : chaque mise en situation est suivie d’un temps de recul.
- Impact durable : plan d’action personnel et rappels espacés après le module.
Le côté ludique vient de la façon d’apprendre (défi, enquête, choix à conséquences, droit à l’erreur), jamais de badges ou de points.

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
