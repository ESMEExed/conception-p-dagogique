import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { TypeSortie, UsageModele } from "@/lib/pipeline/etapes";
import { SCHEMAS_SORTIE } from "@/lib/pipeline/schemas";
import { BETA_REPLI, clientIA, ErreurIA } from "./client";

export type DemandeEtape = {
  modele: string;
  usage: UsageModele;
  type: TypeSortie;
  system: Anthropic.Beta.Messages.BetaTextBlockParam[];
  contenu: Anthropic.Beta.Messages.BetaTextBlockParam[];
};

export type ResultatEtape = {
  sortie: unknown;
  modele: string;
  usage: { entree: number; sortie: number; cache_lu: number; cache_ecrit: number };
};

export type AppelEtape = (d: DemandeEtape) => Promise<ResultatEtape>;

/** Appel réel à Claude, sortie structurée selon le type de l'étape. */
export const appelerEtape: AppelEtape = async (d) => {
  const flux = clientIA().beta.messages.stream({
    model: d.modele,
    max_tokens: 32000,
    betas: [BETA_REPLI],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: {
      effort: d.usage === "conception" ? "high" : "medium",
      format: betaZodOutputFormat(SCHEMAS_SORTIE[d.type]),
    },
    system: d.system,
    messages: [{ role: "user", content: d.contenu }],
  });
  const message = await flux.finalMessage();

  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette étape. Ajoutez une précision et relancez.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("La réponse a été tronquée (longueur maximale atteinte).", "tronque");
  if (!message.parsed_output) throw new ErreurIA("La réponse du modèle ne respecte pas le format attendu.", "format");

  const u = message.usage;
  return {
    sortie: message.parsed_output,
    modele: message.model,
    usage: {
      entree: u.input_tokens,
      sortie: u.output_tokens,
      cache_lu: u.cache_read_input_tokens ?? 0,
      cache_ecrit: u.cache_creation_input_tokens ?? 0,
    },
  };
};
