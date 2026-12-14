import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { IdeesGenereesSchema, type IdeesGenerees } from "@/lib/idees/generation";
import { BETA_REPLI, clientIA, ErreurIA } from "./client";
import { blocsSystemeIdeation, messageIdeation, type ContexteCatalogue, type DemandeIdeation } from "./prompts";

export type ResultatIdeation = {
  sortie: IdeesGenerees;
  modele: string;
  usage: { entree: number; sortie: number; cache_lu: number; cache_ecrit: number };
};

/** Propose et note des idées de formation (modèle de conception). */
export async function genererIdees(
  demande: DemandeIdeation,
  ctx: ContexteCatalogue,
  criteres: { code: string; libelle: string }[],
  modele: string,
): Promise<ResultatIdeation> {
  const flux = clientIA().beta.messages.stream({
    model: modele,
    max_tokens: 32000,
    betas: [BETA_REPLI],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(IdeesGenereesSchema) },
    system: await blocsSystemeIdeation(ctx, criteres),
    messages: [{ role: "user", content: messageIdeation(demande) }],
  });
  const message = await flux.finalMessage();

  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande. Reformulez les notes.", "refus");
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
}
