import type Anthropic from "@anthropic-ai/sdk";
import type { Fiche } from "@/lib/fiche/schema";
import type { PartiePlan, TypeLivrable } from "./schemas";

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

/** Message d'une partie : formation et plan complets (mis en cache), puis la partie demandée. */
export function messagePartie(d: { fiche: Fiche; reference: string | null; plan: PartiePlan[]; index: number; type: TypeLivrable }) {
  const p = d.plan[d.index];
  const plan = d.plan.map((x, i) => `${i + 1}. ${x.titre} (${x.duree_heures} h)`).join("\n");
  const contexte: Anthropic.Beta.Messages.BetaTextBlockParam = {
    type: "text",
    text: `<formation reference="${d.reference ?? ""}">\n${JSON.stringify(d.fiche, null, 2)}\n</formation>\n\n<plan>\n${plan}\n</plan>`,
    cache_control: { type: "ephemeral" },
  };
  const partie = `<module>\nTitre : ${p.titre}\nDurée : ${p.duree_heures} h\nObjectifs :\n${p.objectifs.map((o) => `- ${o}`).join("\n")}\nContenus :\n${p.contenus.map((o) => `- ${o}`).join("\n")}${p.methodes.length ? `\nMéthodes et activités prévues :\n${p.methodes.map((o) => `- ${o}`).join("\n")}` : ""}\n</module>`;
  return [contexte, { type: "text" as const, text: `${partie}\n\n${CONSIGNES[d.type](p, d.index + 1, d.plan.length)}` }];
}

export const SYSTEME_LIVRABLES: Anthropic.Beta.Messages.BetaTextBlockParam[] = [{ type: "text", text: REGLES_LIVRABLES, cache_control: { type: "ephemeral" } }];
