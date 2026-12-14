import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { ETAPES, type DefinitionEtape } from "@/lib/pipeline/etapes";
import { blocsSystemeConception, type ContexteCatalogue } from "./prompts";

type BlocSysteme = Anthropic.Beta.Messages.BetaTextBlockParam;
type BlocMessage = Anthropic.Beta.Messages.BetaTextBlockParam;

export const REGLES_PIPELINE = `Tu conduis le pipeline de conception pédagogique d’ESME Executive Education. Une fiche programme existe déjà ; le pipeline la transforme, étape par étape, en une formation complète : analyse, objectifs, architecture, activités, déroulé détaillé, quiz, contrôle qualité.

Les étapes s’appuient sur Mager (objectifs opérationnels), Bloom (niveaux taxonomiques), Biggs (alignement constructif), les quatre piliers de l’apprentissage de Dehaene (attention, engagement actif, retour d’information, consolidation) et la rétro-ingénierie (partir des situations professionnelles visées).

MÉTHODE
- Tu exécutes une seule étape à la fois : celle qui est demandée à la fin du message. Tu t’appuies sur la fiche et sur les sorties des étapes précédentes, qui ont pu être corrigées à la main par l’équipe : elles font foi.
- Reste fidèle à la fiche (public, durée, objectifs) ; si une étape te conduit à proposer un changement, dis-le explicitement dans points_a_valider.
- Une journée de formation dure 7 heures (deux demi-journées de 3 h 30).
- Les règles ESME (thèmes exclus, plateau technique, « argent public » proscrit, socle/niche) s’appliquent à toutes les étapes.
- Rédige en français soigné, concret, utilisable tel quel par un formateur expert ; pas de jargon pédagogique gratuit.

PLAN DU PIPELINE
${ETAPES.map((e) => `- ${e.code} · ${e.titre} (${e.cadre})`).join("\n")}`;

/** Système : règles ESME, signature, catalogue (point de cache 1), puis règles du pipeline (point de cache 2). */
export async function blocsSystemePipeline(ctx: ContexteCatalogue): Promise<BlocSysteme[]> {
  return [...(await blocsSystemeConception(ctx)), { type: "text", text: REGLES_PIPELINE, cache_control: { type: "ephemeral" } }];
}

export type SortiePrecedente = { code: string; titre: string; sortie: unknown };

/**
 * Message de l'étape : la fiche, puis chaque sortie précédente dans un bloc à part, le point de
 * cache étant posé sur la dernière. L'étape suivante reprend exactement ce préfixe et le relit
 * depuis le cache ; seule la consigne de l'étape (dernier bloc) change.
 */
export function messageEtape(p: {
  programme: unknown;
  precedentes: SortiePrecedente[];
  etape: DefinitionEtape;
  consigne: string;
  precision: string;
}): BlocMessage[] {
  const blocs: BlocMessage[] = [
    { type: "text", text: `<programme>\n${JSON.stringify(p.programme, null, 2)}\n</programme>` },
    ...p.precedentes.map(
      (s): BlocMessage => ({
        type: "text",
        text: `<sortie_etape code="${s.code}" titre="${s.titre}">\n${JSON.stringify(s.sortie, null, 2)}\n</sortie_etape>`,
      }),
    ),
  ];
  blocs[blocs.length - 1] = { ...blocs[blocs.length - 1], cache_control: { type: "ephemeral" } };
  const precision = p.precision.trim() ? `\n\nPrécision de l’équipe pour cette exécution :\n${p.precision.trim()}` : "";
  blocs.push({
    type: "text",
    text: `Exécute maintenant l’étape ${p.etape.code} · ${p.etape.titre} (${p.etape.cadre}).\n\n${p.consigne.trim()}${precision}`,
  });
  return blocs;
}
