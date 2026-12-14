import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FicheSchema, type Fiche } from "@/lib/fiche/schema";
import { controler, normaliser, type Alerte } from "@/lib/fiche/regles";
import { BETA_REPLI, clientIA, ErreurIA } from "./client";
import { blocsSystemeConception, messageDemande, type ContexteCatalogue, type DemandeGeneration } from "./prompts";

export type ResultatGeneration = {
  fiche: Fiche;
  alertes: Alerte[];
  modele: string;
  usage: { entree: number; sortie: number; cache_lu: number; cache_ecrit: number };
};

/** Génère une fiche complète à partir d'une idée libre (modèle de conception). */
export async function genererFiche(
  demande: DemandeGeneration,
  ctx: ContexteCatalogue,
  modele: string,
): Promise<ResultatGeneration> {
  const flux = clientIA().beta.messages.stream({
    model: modele,
    max_tokens: 32000,
    betas: [BETA_REPLI],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "high", format: betaZodOutputFormat(FicheSchema) },
    system: await blocsSystemeConception(ctx),
    messages: [{ role: "user", content: messageDemande(demande) }],
  });
  const message = await flux.finalMessage();

  if (message.stop_reason === "refusal") {
    throw new ErreurIA("Le modèle a décliné cette demande. Reformulez l’idée.", "refus");
  }
  if (message.stop_reason === "max_tokens") {
    throw new ErreurIA("La réponse a été tronquée (longueur maximale atteinte).", "tronque");
  }
  if (!message.parsed_output) {
    throw new ErreurIA("La réponse du modèle ne respecte pas le format de fiche attendu.", "format");
  }

  const fiche = normaliser(message.parsed_output);
  const u = message.usage;
  return {
    fiche,
    alertes: controler(fiche),
    modele: message.model,
    usage: {
      entree: u.input_tokens,
      sortie: u.output_tokens,
      cache_lu: u.cache_read_input_tokens ?? 0,
      cache_ecrit: u.cache_creation_input_tokens ?? 0,
    },
  };
}
