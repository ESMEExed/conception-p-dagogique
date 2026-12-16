import "server-only";
import * as z from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Fiche } from "@/lib/fiche/schema";
import { LigneDerouleSchema, type Deroule, type LigneDeroule } from "@/lib/pipeline/schemas";
import { clientIA, optionsRepli, ErreurIA } from "./client";
import { signaturePedagogique, type BlocSysteme } from "./prompts";

export const REGLES_SEQUENCE = `Tu es ingénieur pédagogique senior chez ESME Executive Education. On te confie une fiche programme, son déroulé pédagogique complet et UNE séquence du déroulé à retravailler selon une consigne.

- Ne retravaille que la séquence demandée ; reste cohérent avec le reste du déroulé (progression, objectifs, enchaînements).
- Garde la même durée (duree_heures) et le même horaire, sauf si la consigne demande explicitement de les changer.
- Sous-objectifs : opérationnels, un par ligne, commençant par un verbe d’action observable.
- Méthodes : pédagogie active et expérientielle ; au moins la moitié du temps en activité (cas, mise en situation, atelier, simulation).
- Aucune activité ne suppose un plateau technique, sauf en fabrication additive : sinon écris « via partenaire / site employeur ».
- Vouvoiement, phrases sobres, apostrophes typographiques (’). N’écris jamais l’expression « argent public ».
- Si la consigne est impossible ou contraire aux règles, reste au plus près de l’original et explique-le dans « explication ».`;

async function systeme(): Promise<BlocSysteme[]> {
  return [
    { type: "text", text: REGLES_SEQUENCE },
    { type: "text", text: `<signature_pedagogique>\n${await signaturePedagogique()}\n</signature_pedagogique>`, cache_control: { type: "ephemeral" } },
  ];
}

export const ACTIONS_SEQUENCE = {
  reformuler: "Reformuler : plus clair et plus précis, sans changer le fond",
  activites: "Rendre plus actif : davantage d’activités concrètes pour les participants",
  detailler: "Détailler : contenus et sous-objectifs plus précis",
  libre: "Consigne libre",
} as const;
export type ActionSequence = keyof typeof ACTIONS_SEQUENCE;

/** Message utilisateur : le contexte complet, puis la séquence visée et la consigne. */
export function messageSequence(fiche: Fiche, deroule: Deroule, bloc: number, ligne: number, demande: string): string {
  const b = deroule.blocs[bloc];
  return `<fiche>\n${JSON.stringify(fiche, null, 2)}\n</fiche>\n\n<deroule>\n${JSON.stringify(deroule, null, 2)}\n</deroule>\n\n`
    + `Retravaille uniquement la séquence n° ${ligne + 1} du bloc « ${b.titre} » :\n<sequence>\n${JSON.stringify(b.lignes[ligne], null, 2)}\n</sequence>\n\n<consigne>\n${demande}\n</consigne>`;
}

/** Propose une nouvelle version d'une séquence du déroulé (modèle des tâches courantes). */
export async function reformulerSequence(
  fiche: Fiche, deroule: Deroule, bloc: number, ligne: number, action: ActionSequence, consigne: string, modele: string,
): Promise<{ ligne: LigneDeroule; explication: string; modele: string }> {
  const Sortie = z.object({
    sequence: LigneDerouleSchema,
    explication: z.string().describe("Une ou deux phrases : ce qui a changé et pourquoi"),
  });
  const demande = action === "libre" ? consigne : `${ACTIONS_SEQUENCE[action]}.${consigne ? ` Précision : ${consigne}` : ""}`;
  const message = await clientIA()
    .beta.messages.stream({
      model: modele,
      max_tokens: 16000,
      ...optionsRepli(modele),
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(Sortie) },
      system: await systeme(),
      messages: [{ role: "user", content: messageSequence(fiche, deroule, bloc, ligne, demande) }],
    })
    .finalMessage();
  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("La proposition a été tronquée.", "tronque");
  if (!message.parsed_output) throw new ErreurIA("La proposition ne respecte pas le format d’une séquence.", "format");
  return { ligne: message.parsed_output.sequence, explication: message.parsed_output.explication, modele: message.model };
}
