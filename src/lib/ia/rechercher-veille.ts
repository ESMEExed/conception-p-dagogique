import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { DISPOSITIFS, ENJEUX, SECTEURS } from "@/lib/idees/referentiel";
import { FLUX, urlsConsultees, type Flux, type NoteGeneree } from "@/lib/veille/regles";
import { BETA_REPLI, clientIA, ErreurIA } from "./client";
import { blocsSystemeVeille, messageVeille, type ContexteCatalogue } from "./prompts";

type Message = Anthropic.Beta.Messages.BetaMessageParam;
type Bloc = Anthropic.Beta.Messages.BetaContentBlock;

export const OUTIL_NOTE = "enregistrer_note_veille";
const TOURS_MAX = 10;

const chaineOuNull = { type: ["string", "null"] } as const;
const listeTextes = { type: "array", items: { type: "string" } } as const;

/** Outil client par lequel le modèle rend sa note (strict : le schéma est garanti). */
export const OUTIL_ENREGISTRER = {
  name: OUTIL_NOTE,
  description:
    "Enregistre la note de veille du flux. Chaque fait doit porter l’URL exacte d’une page consultée avec web_search ou web_fetch. Si aucune source fiable n’a été trouvée, aucune_source = true et faits = [].",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["titre", "resume", "date_publication", "thematique", "aucune_source", "faits", "tags_enjeux", "tags_secteurs", "tags_metiers", "tags_dispositifs"],
    properties: {
      titre: { type: "string" },
      resume: { type: "string" },
      date_publication: { ...chaineOuNull, description: "AAAA-MM-JJ" },
      thematique: { ...chaineOuNull, description: "Code de thématique de la liste, ou null" },
      aucune_source: { type: "boolean" },
      faits: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["texte", "url", "titre_source", "extrait_cite"],
          properties: {
            texte: { type: "string" },
            url: { type: "string", description: "URL exacte de la page consultée" },
            titre_source: { type: "string" },
            extrait_cite: { type: "string" },
          },
        },
      },
      tags_enjeux: { type: "array", items: { type: "string", enum: [...ENJEUX] } },
      tags_secteurs: { type: "array", items: { type: "string", enum: [...SECTEURS] } },
      tags_metiers: listeTextes,
      tags_dispositifs: { type: "array", items: { type: "string", enum: DISPOSITIFS.map(([c]) => c) } },
    },
  },
} satisfies Anthropic.Beta.Messages.BetaTool;

/** Validation côté client de l'entrée de l'outil (l'analyse tolérante du flux peut tronquer). */
export const EntreeNoteSchema = z.object({
  titre: z.string(),
  resume: z.string(),
  date_publication: z.string().nullable(),
  thematique: z.string().nullable(),
  aucune_source: z.boolean(),
  faits: z.array(z.object({ texte: z.string(), url: z.string(), titre_source: z.string(), extrait_cite: z.string() })),
  tags_enjeux: z.array(z.string()),
  tags_secteurs: z.array(z.string()),
  tags_metiers: z.array(z.string()),
  tags_dispositifs: z.array(z.string()),
});

export type ResultatRecherche = {
  sortie: NoteGeneree & { aucune_source: boolean };
  consultees: Set<string>;
  modele: string;
  usage: { entree: number; sortie: number; cache_lu: number; cache_ecrit: number; recherches: number; lectures: number };
};

/**
 * Recherche web d'un flux de veille (modèle courant). Boucle manuelle : un tour mis
 * en pause par les outils serveur (pause_turn) est renvoyé tel quel pour reprendre ;
 * la note est rendue par l'outil client enregistrer_note_veille.
 */
export async function rechercherVeille(
  flux: Flux,
  ctx: ContexteCatalogue,
  options: { modele: string; faitsMax: number; date: string },
): Promise<ResultatRecherche> {
  const system = blocsSystemeVeille(ctx, { enjeux: ENJEUX, secteurs: SECTEURS, dispositifs: DISPOSITIFS.map(([c, l]) => `${c} (${l})`) });
  const messages: Message[] = [
    { role: "user", content: messageVeille({ libelle: FLUX[flux].libelle, consigne: FLUX[flux].consigne, date: options.date, faitsMax: options.faitsMax }) },
  ];
  const blocs: Bloc[] = [];
  const usage = { entree: 0, sortie: 0, cache_lu: 0, cache_ecrit: 0, recherches: 0, lectures: 0 };
  let modele = options.modele;
  let relances = 0;

  for (let tour = 0; tour < TOURS_MAX; tour++) {
    const message = await clientIA()
      .beta.messages.stream({
        model: options.modele,
        max_tokens: 16000,
        betas: [BETA_REPLI],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        system,
        tools: [
          { type: "web_search_20260318", name: "web_search", max_uses: 6, user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" } },
          { type: "web_fetch_20260318", name: "web_fetch", max_uses: 6, max_content_tokens: 20000 },
          OUTIL_ENREGISTRER,
        ],
        tool_choice: { type: "auto" },
        messages,
      })
      .finalMessage();

    modele = message.model;
    blocs.push(...message.content);
    const u = message.usage;
    usage.entree += u.input_tokens;
    usage.sortie += u.output_tokens;
    usage.cache_lu += u.cache_read_input_tokens ?? 0;
    usage.cache_ecrit += u.cache_creation_input_tokens ?? 0;
    usage.recherches += u.server_tool_use?.web_search_requests ?? 0;
    usage.lectures += u.server_tool_use?.web_fetch_requests ?? 0;

    if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette recherche.", "refus");

    const appel = message.content.find((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use" && b.name === OUTIL_NOTE);
    if (appel && message.stop_reason !== "max_tokens") {
      const entree = EntreeNoteSchema.safeParse(appel.input);
      if (entree.success) {
        return { sortie: entree.data, consultees: urlsConsultees(blocs as { type: string }[]), modele, usage };
      }
      if (relances++ >= 2) throw new ErreurIA("La note rendue par le modèle ne respecte pas le format attendu.", "format");
      messages.push(
        { role: "assistant", content: message.content },
        { role: "user", content: [{ type: "tool_result", tool_use_id: appel.id, is_error: true, content: `Entrée invalide : ${entree.error.message.slice(0, 500)}. Rappelle l’outil avec une entrée complète.` }] },
      );
      continue;
    }
    if (message.stop_reason === "max_tokens") throw new ErreurIA("La recherche a été tronquée (longueur maximale atteinte).", "tronque");

    messages.push({ role: "assistant", content: message.content });
    if (message.stop_reason === "pause_turn") continue;
    // Fin de tour sans note : on demande l'enregistrement (au plus deux fois).
    if (relances++ >= 2) throw new ErreurIA("Le modèle n’a pas rendu de note de veille.", "format");
    messages.push({ role: "user", content: `Enregistre maintenant ta note avec l’outil ${OUTIL_NOTE} (aucune_source = true si tu n’as trouvé aucune source fiable).` });
  }
  throw new ErreurIA("La recherche n’a pas abouti dans le nombre de tours prévu.", "api");
}
