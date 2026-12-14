import "server-only";
import * as z from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { FicheSchema, type Fiche, type TypeSection } from "@/lib/fiche/schema";
import { LIBELLES_SECTIONS } from "@/lib/fiche/texte";
import { BETA_REPLI, clientIA, ErreurIA } from "./client";
import { blocsSystemeReecriture } from "./prompts";

export const ACTIONS_IA = {
  reformuler: "Reformuler : plus clair et plus fluide, sans changer le fond",
  raccourcir: "Raccourcir : même contenu, formulation plus concise",
  operationnel: "Rendre plus opérationnel : plus concret, ancré dans les situations de travail",
  conformite: "Mettre en conformité avec les règles ESME et le format catalogue",
  libre: "Consigne libre",
} as const;
export type ActionIA = keyof typeof ACTIONS_IA;

export type PropositionIA = { valeur: unknown; explication: string; modele: string };

/** Propose une nouvelle version d'une section (modèle des tâches courantes). */
export async function reecrireSection(
  fiche: Fiche,
  type: TypeSection,
  action: ActionIA,
  consigne: string,
  modele: string,
): Promise<PropositionIA> {
  const Sortie = z.object({
    valeur: FicheSchema.shape[type],
    explication: z.string().describe("Une ou deux phrases : ce qui a changé et pourquoi"),
  });
  const demande = action === "libre" ? consigne : `${ACTIONS_IA[action]}.${consigne ? ` Précision : ${consigne}` : ""}`;

  const message = await clientIA()
    .beta.messages.stream({
      model: modele,
      max_tokens: 16000,
      betas: [BETA_REPLI],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(Sortie) },
      system: await blocsSystemeReecriture(),
      messages: [
        {
          role: "user",
          content: `<fiche_complete>\n${JSON.stringify(fiche, null, 2)}\n</fiche_complete>\n\nRéécris uniquement la section « ${LIBELLES_SECTIONS[type]} » (champ ${type}).\n\n<consigne>\n${demande}\n</consigne>`,
        },
      ],
    })
    .finalMessage();

  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("La proposition a été tronquée.", "tronque");
  if (!message.parsed_output) throw new ErreurIA("La proposition ne respecte pas le format de la section.", "format");
  return { ...message.parsed_output, modele: message.model };
}
