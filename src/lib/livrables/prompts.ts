import type Anthropic from "@anthropic-ai/sdk";
import type { Fiche } from "@/lib/fiche/schema";
import type { PartiePlan, TypeLivrable } from "./schemas";
import { texteSource, type ModeSource, type SourceSupport } from "./source";

export const REGLES_LIVRABLES = `Tu rédiges les supports pédagogiques d’ESME Executive Education, la formation continue de l’ESME, grande école d’ingénieurs : présentation PowerPoint du formateur, fiche mémo remise aux participants, exercices avec corrigés. Les participants sont des professionnels en poste ; les formateurs sont des experts du domaine.

SIGNATURE PÉDAGOGIQUE ESME
- Maîtrise : l’expertise de la formation des ingénieurs, rigueur et exactitude.
- Terrain : chaque notion part d’une situation réelle du métier des participants.
- Opérationnalité : méthodes et outils immédiatement mobilisables au poste de travail.

RÈGLES
- Suis le déroulé fourni : mêmes modules, mêmes objectifs, mêmes contenus, dans le même ordre ; n’ajoute pas de hors-sujet.
- Exactitude d’abord : pas de chiffre, de date, de norme ou de texte réglementaire inventé. En cas de doute, formule un ordre de grandeur prudent ou une question à poser au groupe.
- Pas de plateau technique (sauf fabrication additive) : toute manipulation d’équipement se fait « via partenaire / site employeur ».
- N’écris jamais l’expression « argent public ».
- Aucune donnée personnelle réelle : personnages et entreprises des cas sont fictifs.
- Français soigné, vouvoiement, apostrophes typographiques (’).

PRÉSENTATION POWERPOINT (support)
- Une diapositive = un message. Titres explicites qui énoncent l’idée, pas seulement le thème.
- Texte affiché bref : 3 à 6 points de 15 mots au plus ; le détail va dans les notes du formateur.
- Varie les types de diapositives pour un support vivant et clair : schémas d’étapes, comparaisons, exemples de terrain, repères chiffrés, activités des participants, synthèses.
- Chaque séquence du module : ouverture (situation ou question), apports, au moins une activité, synthèse « à retenir ».
- Au moins la moitié du temps du module est consacrée aux activités : les diapositives « activite » portent la consigne et la durée.
- Produis exactement le nombre de diapositives demandé (à 2 près) : le support doit couvrir toute la durée du module.

FICHE MÉMO
- Une à deux pages, à garder près de soi au poste : l’essentiel, la méthode, les pièges, le vocabulaire, les actions dès demain.

SUPPORT DU FORMATEUR (quand il est fourni)
- Le support du formateur couvre toute la formation : pour chaque module, prends-en la partie qui correspond à ses objectifs et contenus.
- Remets-le au format ESME : titres explicites, une idée par diapositive, texte bref, types de diapositives adaptés au contenu (étapes, comparaison, exemple, chiffres, activité, synthèse).
- Garde ses chiffres, exemples, références et vocabulaire tels quels ; ne corrige un contenu que s'il est manifestement faux, et signale-le dans les notes (« À vérifier par le formateur : … »).
- Ignore les mentions d'un autre organisme (logo, nom, coordonnées) : le support devient un support ESME.

EXERCICES
- Situations professionnelles réalistes avec toutes les données nécessaires pour travailler.
- Consignes claires et numérotées, production attendue, corrigé détaillé pour le formateur, critères de réussite observables.`;

const CONSIGNES: Record<TypeLivrable, (p: PartiePlan, n: number, total: number) => string> = {
  support: (p, n, total) =>
    `Rédige la présentation PowerPoint du module ${n} sur ${total} : « ${p.titre} » (${p.duree_heures} h). Produis ${p.cible} diapositives (à 2 près), sans diapositive de titre ni de sommaire (elles sont ajoutées automatiquement).`,
  memo: () => "Rédige la fiche mémo de toute la formation, remise aux participants à la fin.",
  exercices: (p, n, total) =>
    `Rédige les exercices du module ${n} sur ${total} : « ${p.titre} » (${p.duree_heures} h). Produis ${p.cible} exercices, dont la durée totale tient dans le temps d’activité du module.`,
};

const CONSIGNES_SOURCE: Record<ModeSource, Record<TypeLivrable, string>> = {
  reprise: {
    support:
      "Mode « remise au graphisme ESME » : reprends fidèlement le contenu du support du formateur pour ce module (notions, exemples, chiffres, activités, dans son ordre), sans ajouter de notion nouvelle. Pour atteindre le nombre de diapositives demandé, découpe les diapositives denses (une idée par diapositive) et ajoute seulement des diapositives de structure tirées du déroulé : ouverture, consigne d’activité, synthèse. Les notes reprennent les notes du formateur ; à défaut, elles expliquent la diapositive à partir de son contenu. Si une notion du module manque dans le support, traite-la en une diapositive et écris dans ses notes « À compléter par le formateur ».",
    memo: "Rédige la fiche mémo à partir du support du formateur uniquement (aucune notion qui n’y figure pas).",
    exercices: "Appuie les exercices sur le contenu du support du formateur.",
  },
  etoffer: {
    support:
      "Mode « remise au graphisme ESME et enrichissement » : pars du support du formateur pour ce module et garde toutes ses notions, exemples et chiffres ; puis étoffe-le jusqu’au nombre de diapositives demandé : explications plus complètes, cas de terrain, schémas d’étapes, comparaisons, repères, activités et synthèses, en cohérence avec les objectifs et contenus du déroulé. Les notes reprennent et complètent celles du formateur.",
    memo: "Rédige la fiche mémo à partir du support du formateur, complété par les contenus du déroulé.",
    exercices: "Appuie les exercices sur le contenu du support du formateur, complété par les contenus du déroulé.",
  },
  notes: {
    support:
      "Mode « vrai support à partir des notes » : le document du formateur n’est qu’un ensemble de notes (plan, idées, mots-clés, exemples, chiffres). Rédige un support de cours complet et professionnel pour ce module : chaque idée des notes devient une notion expliquée, illustrée (cas de terrain, schéma d’étapes, comparaison, repères) et mise en activité, jusqu’au nombre de diapositives demandé. Garde toutes les idées, exemples et chiffres des notes, dans leur logique ; complète par les objectifs et contenus du déroulé. Les notes du formateur sont entièrement rédigées (ce qu’il dit, l’exemple, la question à poser, la transition).",
    memo: "Rédige la fiche mémo à partir des notes du formateur, développées et complétées par les contenus du déroulé.",
    exercices: "Appuie les exercices sur les notes du formateur, développées et complétées par les contenus du déroulé.",
  },
};

/** Message d'une partie : formation et plan complets (mis en cache), puis la partie demandée. */
export function messagePartie(d: { fiche: Fiche; reference: string | null; plan: PartiePlan[]; index: number; type: TypeLivrable; source?: SourceSupport | null }) {
  const p = d.plan[d.index];
  const plan = d.plan.map((x, i) => `${i + 1}. ${x.titre} (${x.duree_heures} h)`).join("\n");
  const contexte: Anthropic.Beta.Messages.BetaTextBlockParam = {
    type: "text",
    text: `<formation reference="${d.reference ?? ""}">\n${JSON.stringify(d.fiche, null, 2)}\n</formation>\n\n<plan>\n${plan}\n</plan>${d.source ? `\n\n${texteSource(d.source)}` : ""}`,
    cache_control: { type: "ephemeral" },
  };
  const partie = `<module>\nTitre : ${p.titre}\nDurée : ${p.duree_heures} h\nObjectifs :\n${p.objectifs.map((o) => `- ${o}`).join("\n")}\nContenus :\n${p.contenus.map((o) => `- ${o}`).join("\n")}${p.methodes.length ? `\nMéthodes et activités prévues :\n${p.methodes.map((o) => `- ${o}`).join("\n")}` : ""}\n</module>`;
  return [contexte, { type: "text" as const, text: `${partie}\n\n${CONSIGNES[d.type](p, d.index + 1, d.plan.length)}${d.source ? `\n\n${CONSIGNES_SOURCE[d.source.mode][d.type]}` : ""}` }];
}

export const SYSTEME_LIVRABLES: Anthropic.Beta.Messages.BetaTextBlockParam[] = [{ type: "text", text: REGLES_LIVRABLES, cache_control: { type: "ephemeral" } }];
