import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { NB_QUESTIONS, NewsletterGenereeSchema, type NewsletterGeneree } from "@/lib/newsletter/regles";
import { clientIA, optionsRepli, ErreurIA } from "./client";

export const REGLES_NEWSLETTER = `Tu rédiges la newsletter trimestrielle des formateurs d’ESME Executive Education, la formation continue de l’ESME, grande école d’ingénieurs. Les formateurs sont des experts (ingénieurs, consultants, managers techniques) qui animent nos formations en énergie et environnement, industrie, numérique et IA, cybersécurité et management de projet.

BUT
- Tenir les formateurs à jour de ce qui change dans leurs secteurs, dans la réglementation, dans la formation professionnelle et dans la démarche qualité Qualiopi, pour qu’ils l’intègrent dans leurs séances.
- Chaque rubrique dit le fait, ce qu’il change pour les stagiaires, et comment l’intégrer concrètement en formation (exemple, étude de cas, point de vigilance).

SOURCES (impératif)
- N’utilise que les faits des notes de veille fournies. Chaque rubrique cite au moins un repère de note (N1, N2…) dans sources.
- N’invente ni chiffre, ni date, ni texte de loi, ni URL. Si une information manque, n’en parle pas.
- N’écris jamais l’expression « argent public ».

QUIZ
- ${NB_QUESTIONS.min} à ${NB_QUESTIONS.max} questions à choix unique, 3 ou 4 réponses chacune, une seule bonne réponse.
- Chaque question porte sur un contenu de la newsletter : un formateur qui l’a lue doit pouvoir répondre. Pas de piège sur des détails anecdotiques.
- Varie la position de la bonne réponse. Les mauvaises réponses sont plausibles.

Ton : professionnel, direct, bienveillant ; vouvoiement. Français soigné, apostrophes typographiques (’).`;

export type NoteNewsletter = { repere: string; flux: string; titre: string; resume: string; faits: string[] };

export function messageNewsletter(d: { debut: string; fin: string; notes: NoteNewsletter[] }): string {
  const notes = d.notes
    .map((n) => `<note repere="${n.repere}" flux="${n.flux}">\n${n.titre}\n${n.resume}${n.faits.length ? `\nFaits :\n${n.faits.map((f) => `- ${f}`).join("\n")}` : ""}\n</note>`)
    .join("\n");
  return `<notes_veille periode="${d.debut} au ${d.fin}">\n${notes}\n</notes_veille>\n\nRédige le numéro de la newsletter des formateurs pour cette période, puis son quiz.`;
}

export type ResultatNewsletter = { sortie: NewsletterGeneree; modele: string };

/** Rédige la newsletter et son quiz à partir des notes de veille (modèle de conception). */
export async function genererNewsletter(d: { debut: string; fin: string; notes: NoteNewsletter[] }, modele: string): Promise<ResultatNewsletter> {
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [{ type: "text", text: REGLES_NEWSLETTER, cache_control: { type: "ephemeral" } }];
  const message = await clientIA()
    .beta.messages.stream({
      model: modele,
      max_tokens: 24000,
      ...optionsRepli(modele),
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(NewsletterGenereeSchema) },
      system,
      messages: [{ role: "user", content: messageNewsletter(d) }],
    })
    .finalMessage();

  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("La réponse a été tronquée (longueur maximale atteinte).", "tronque");
  if (!message.parsed_output) throw new ErreurIA("La réponse du modèle ne respecte pas le format attendu.", "format");
  return { sortie: message.parsed_output, modele: message.model };
}
