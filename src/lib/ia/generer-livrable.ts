import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { SCHEMAS_PARTIE, type TypeLivrable } from "@/lib/livrables/schemas";
import { clientIA, optionsRepli, ErreurIA } from "./client";

export type ResultatPartie = { partie: unknown; modele: string; usage: { entree: number; sortie: number; cache_lu: number; cache_ecrit: number } };
export type AppelPartie = (d: { modele: string; type: TypeLivrable; system: Anthropic.Beta.Messages.BetaTextBlockParam[]; contenu: Anthropic.Beta.Messages.BetaTextBlockParam[] }) => Promise<ResultatPartie>;

/** Appel réel à Claude (modèle de conception), sortie structurée selon le livrable. */
export const appelerPartie: AppelPartie = async (d) => {
  const message = await clientIA()
    .beta.messages.stream({
      model: d.modele,
      max_tokens: 48000,
      ...optionsRepli(d.modele),
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(SCHEMAS_PARTIE[d.type]) },
      system: d.system,
      messages: [{ role: "user", content: d.contenu }],
    })
    .finalMessage();
  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("La réponse a été tronquée (longueur maximale atteinte).", "tronque");
  if (!message.parsed_output) throw new ErreurIA("La réponse du modèle ne respecte pas le format attendu.", "format");
  const u = message.usage;
  return {
    partie: message.parsed_output,
    modele: message.model,
    usage: { entree: u.input_tokens, sortie: u.output_tokens, cache_lu: u.cache_read_input_tokens ?? 0, cache_ecrit: u.cache_creation_input_tokens ?? 0 },
  };
};

