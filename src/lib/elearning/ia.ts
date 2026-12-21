import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import * as z from "zod/v4";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Fiche } from "@/lib/fiche/schema";
import type { Deroule } from "@/lib/pipeline/schemas";
import { clientIA, optionsRepli, ErreurIA } from "@/lib/ia/client";
import { signaturePedagogique } from "@/lib/ia/prompts";
import { urlsConsultees } from "@/lib/veille/regles";
import {
  LigneTranspositionIA, RecommandationIA, TranspositionIA,
  type LigneTranspositionIA as LigneIA,
} from "./regles";
import { EcransModuleIA, ScenarioIA, verifierEcrans, verifierScenario, type EcranIA, type Storyboard } from "./storyboard";
import {
  blocScenario, contexteStoryboard, messageEcransModule, messageScenario, type LigneValidee,
  METHODE_PRODUCTION, messageActivitesModule, messageReecriture, type EcranAProduire,
  SYSTEME_BENCHMARK, messageAutreProposition, messageBenchmark, messageRecommandation, messageTransposition,
  systemeElearning, type Cadrage, contexteSimple, messageScenarioSimple, type SourceSimpleTexte,
} from "./prompts";
import { genresPour, lotsParForme, schemaActivite, schemaProductionModule, type Activite, type Genre } from "./activites";
import { filtrerBenchmark, type FormationConcurrente } from "./benchmark";
import { RelectureIA } from "./relecture";

type Source = { titre: string; objectifs: readonly string[]; fiche: Fiche; deroule: Deroule; cadrage: Cadrage };

/** L'API refuse un format de réponse trop complexe (« compiled grammar is too large »). */
export function formatTropGros(e: unknown): boolean {
  return /grammar is too large/i.test(e instanceof Error ? e.message : String(e));
}

/** Appel structuré (sortie validée par le schéma zod), en flux pour les réponses longues. */
type Contenu = string | Anthropic.Beta.Messages.BetaTextBlockParam[];
async function appelStructure<T extends z.ZodType>(schema: T, modele: string, message: Contenu, effort: "low" | "medium" | "high", maxTokens: number): Promise<{ sortie: z.infer<T>; modele: string }> {
  const reponse = await clientIA()
    .beta.messages.stream({
      model: modele,
      max_tokens: maxTokens,
      ...optionsRepli(modele),
      thinking: { type: "adaptive" },
      output_config: { effort, format: betaZodOutputFormat(schema) },
      system: systemeElearning(await signaturePedagogique()),
      messages: [{ role: "user", content: message }],
    })
    .finalMessage();
  if (reponse.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (reponse.stop_reason === "max_tokens") throw new ErreurIA("La réponse a été tronquée (longueur maximale atteinte).", "tronque");
  if (!reponse.parsed_output) throw new ErreurIA("La réponse ne respecte pas le format attendu.", "format");
  return { sortie: reponse.parsed_output as z.infer<T>, modele: reponse.model };
}

/** Format recommandé et ses trois raisons (modèle de conception). */
export async function recommanderFormat(s: Source, modele: string) {
  const r = await appelStructure(RecommandationIA, modele, messageRecommandation(s.titre, s.objectifs, s.fiche, s.deroule, s.cadrage), "medium", 16000);
  return { ...r.sortie, raisons: r.sortie.raisons.slice(0, 3), modele: r.modele };
}

/** Transposition complète, séquence par séquence (modèle de conception). */
export async function transposer(s: Source, modele: string) {
  return appelStructure(TranspositionIA, modele, messageTransposition(s.titre, s.objectifs, s.fiche, s.deroule, s.cadrage), "medium", 64000);
}

/** Autre proposition pour une seule séquence. */
export async function autreProposition(s: Source, modele: string, ordre: number, actuelle: string, consigne: string): Promise<{ sortie: LigneIA; modele: string }> {
  const Sortie = z.object({ sequence: LigneTranspositionIA });
  const r = await appelStructure(Sortie, modele, messageAutreProposition(s.titre, s.objectifs, s.fiche, s.deroule, s.cadrage, ordre, actuelle, consigne), "medium", 16000);
  if (r.sortie.sequence.ordre !== ordre) r.sortie.sequence.ordre = ordre;
  return { sortie: r.sortie.sequence, modele: r.modele };
}

/* ------------------------------------------------------------------ storyboard */

export type SourceStoryboard = Source & {
  lignes: LigneValidee[];
  bilan: { numero: number; atteignable_distance: boolean; temps_synchrone: string }[];
  /** Mode simple : la source du cours (support de cours ou déroulé). */
  simple?: SourceSimpleTexte;
};

/**
 * Contexte commun (formation, cadrage, déroulé, transposition), mis en cache entre les appels.
 * En mode simple : la formation, la source (support ou déroulé) et la méthode du mode simple.
 */
const contexte = (s: SourceStoryboard) => s.simple
  ? contexteSimple({ titre: s.titre, objectifs: s.objectifs, fiche: s.fiche, deroule: s.deroule, source: s.simple })
  : contexteStoryboard({ titre: s.titre, objectifs: s.objectifs, fiche: s.fiche, deroule: s.deroule, cadrage: s.cadrage, lignes: s.lignes, bilan: s.bilan });

/** Scénario d'ensemble : fil rouge, modules, plan d'évaluation (modèle de conception). */
export async function genererScenario(s: SourceStoryboard, modele: string) {
  const elearning = s.lignes.filter((l) => l.decision === "elearning").map((l) => l.ordre);
  const r = await appelStructure(ScenarioIA, modele, [
    { type: "text", text: contexte(s), cache_control: { type: "ephemeral" } },
    { type: "text", text: s.simple ? messageScenarioSimple(s.objectifs.length, s.simple.origine, elearning) : messageScenario(s.objectifs.length, elearning) },
  ], "high", 32000);
  return { sortie: verifierScenario(r.sortie, s.lignes, s.objectifs.length, { souple: Boolean(s.simple) }), modele: r.modele };
}

/** Écrans d'un module (modèle de conception). Le scénario fait partie du préfixe mis en cache. */
export async function genererEcransModule(s: SourceStoryboard, scenario: Storyboard, n: number, modele: string): Promise<{ ecrans: EcranIA[]; modele: string }> {
  const total = scenario.modules?.length ?? 0;
  const r = await appelStructure(EcransModuleIA, modele, [
    { type: "text", text: contexte(s) },
    { type: "text", text: blocScenario(scenario), cache_control: { type: "ephemeral" } },
    { type: "text", text: messageEcransModule(n, total, n === total) },
  ], "medium", 48000);
  const souple = Boolean(s.simple);
  return { ecrans: verifierEcrans(r.sortie.ecrans, s.lignes, s.objectifs.length, { souple, sequenceParDefaut: scenario.modules?.[n - 1]?.sequences[0] }), modele: r.modele };
}

/* ------------------------------------------------------------------ benchmark (recherche web) */

const OUTIL = "enregistrer_benchmark";
const OUTIL_BENCHMARK = {
  name: OUTIL,
  description: "Enregistre les formations concurrentes trouvées. Chaque lien est l’URL exacte d’une page consultée avec web_search ou web_fetch.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["formations"],
    properties: {
      formations: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["nom", "organisme", "lien", "format", "a_retenir"],
          properties: {
            nom: { type: "string" },
            organisme: { type: "string" },
            lien: { type: "string", description: "URL exacte de la page consultée" },
            format: { type: "string", description: "Modalité et durée annoncées" },
            a_retenir: { type: "string", description: "Ce qui servirait un objectif de notre formation, en une phrase" },
          },
        },
      },
    },
  },
} satisfies Anthropic.Beta.Messages.BetaTool;

const EntreeBenchmark = z.object({
  formations: z.array(z.object({ nom: z.string(), organisme: z.string(), lien: z.string(), format: z.string(), a_retenir: z.string() })),
});

/**
 * Cherche au moins 5 formations concurrentes (modèle courant, recherche web). Les liens qui ne
 * viennent pas d'une page réellement consultée sont écartés : aucun lien inventé.
 */
export async function rechercherBenchmark(titre: string, objectifs: readonly string[], publicCible: string, modele: string): Promise<{ formations: FormationConcurrente[]; ecartees: number; modele: string }> {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: "user", content: messageBenchmark(titre, objectifs, publicCible) }];
  const blocs: Anthropic.Beta.Messages.BetaContentBlock[] = [];
  let relances = 0;
  for (let tour = 0; tour < 8; tour++) {
    const m = await clientIA()
      .beta.messages.stream({
        model: modele,
        max_tokens: 16000,
        ...optionsRepli(modele),
        thinking: { type: "adaptive" },
        output_config: { effort: "low" },
        system: SYSTEME_BENCHMARK,
        tools: [
          { type: "web_search_20260318", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" } },
          { type: "web_fetch_20260318", name: "web_fetch", max_uses: 3, max_content_tokens: 8000 },
          OUTIL_BENCHMARK,
        ],
        tool_choice: { type: "auto" },
        messages,
      })
      .finalMessage();
    blocs.push(...m.content);
    if (m.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette recherche.", "refus");
    const appel = m.content.find((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use" && b.name === OUTIL);
    if (appel && m.stop_reason !== "max_tokens") {
      const e = EntreeBenchmark.safeParse(appel.input);
      if (e.success) {
        const { retenues, ecartees } = filtrerBenchmark(e.data.formations, urlsConsultees(blocs as { type: string }[]));
        return { formations: retenues, ecartees, modele: m.model };
      }
      if (relances++ >= 2) throw new ErreurIA("Le benchmark rendu ne respecte pas le format attendu.", "format");
      messages.push(
        { role: "assistant", content: m.content },
        { role: "user", content: [{ type: "tool_result", tool_use_id: appel.id, is_error: true, content: `Entrée invalide : ${e.error.message.slice(0, 400)}` }] },
      );
      continue;
    }
    if (m.stop_reason === "max_tokens") throw new ErreurIA("La recherche a été tronquée.", "tronque");
    messages.push({ role: "assistant", content: m.content });
    if (m.stop_reason === "pause_turn") continue;
    if (relances++ >= 2) throw new ErreurIA("Le modèle n’a pas rendu de benchmark.", "format");
    messages.push({ role: "user", content: `Enregistre maintenant le résultat avec l’outil ${OUTIL}.` });
  }
  throw new ErreurIA("La recherche n’a pas abouti.", "api");
}

/* ------------------------------------------------------------------ production des activités */

/**
 * Activités jouables des écrans d'un module (modèle de rédaction courant). Le contexte, le
 * scénario et la méthode de production forment le préfixe mis en cache d'un module à l'autre.
 */
export async function genererActivitesModule(
  s: SourceStoryboard, scenario: Storyboard, n: number, ecrans: EcranAProduire[], modele: string,
): Promise<{ activites: { ordre: number; activite: Activite }[]; modele: string }> {
  const total = scenario.modules?.length ?? 0;
  // Une forme par écran (la forme attendue) et des lots d'au plus trois formes : le format
  // structuré reste sous la taille admise par l'API. Le préfixe commun est relu en cache.
  const activites: { ordre: number; activite: Activite }[] = [];
  let modeleUtilise = modele;
  const ecrire = (lot: EcranAProduire[]) =>
    appelStructure(schemaProductionModule(lot.map((e) => e.genres[0] as Genre)), modele, [
      { type: "text", text: contexte(s) },
      { type: "text", text: `${blocScenario(scenario)}\n\n${METHODE_PRODUCTION}`, cache_control: { type: "ephemeral" } },
      { type: "text", text: messageActivitesModule(n, total, scenario.modules?.[n - 1]?.titre ?? "", lot) },
    ], "medium", 48000);
  for (const lot of lotsParForme(ecrans.map((e) => ({ ...e, genres: e.genres.slice(0, 1) })))) {
    let resultats;
    try {
      resultats = [await ecrire(lot)];
    } catch (e) {
      // Format encore jugé trop gros par l'API : une forme par appel.
      if (!formatTropGros(e) || lotsParForme(lot, 1).length < 2) throw e;
      resultats = [];
      for (const petit of lotsParForme(lot, 1)) resultats.push(await ecrire(petit));
    }
    for (const r of resultats) {
      activites.push(...(r.sortie.ecrans as { ordre: number; activite: Activite }[]));
      modeleUtilise = r.modele;
    }
  }
  return { activites, modele: modeleUtilise };
}

/**
 * Réécriture d'une activité à la demande (modèle de rédaction courant). Même préfixe mis en
 * cache que la production ; la réponse devient une proposition avant / après, jamais appliquée
 * sans l'accord d'une personne.
 */
export async function reecrireActivite(
  s: SourceStoryboard, scenario: Storyboard, ecran: EcranAProduire, activite: Activite, consigne: string, modele: string,
): Promise<{ activite: Activite; modele: string }> {
  // Formes possibles pour cet écran, plus la forme actuelle (la consigne peut demander d'en changer).
  const genres: Genre[] = [activite.genre, ...(genresPour(ecran.type_activite) as Genre[])];
  const reecrire = (formes: Genre[]) => appelStructure(z.object({ activite: schemaActivite(formes) }), modele, [
    { type: "text", text: contexte(s) },
    { type: "text", text: `${blocScenario(scenario)}\n\n${METHODE_PRODUCTION}`, cache_control: { type: "ephemeral" } },
    { type: "text", text: messageReecriture(ecran, activite, consigne) },
  ], "low", 16000);
  // Format jugé trop gros par l'API : on garde la forme actuelle seulement.
  const r = await reecrire(genres).catch((e) => {
    if (formatTropGros(e) && new Set(genres).size > 1) return reecrire([activite.genre]);
    throw e;
  });
  const sortie = r.sortie.activite as Activite;
  // Le fichier d'un média reste celui déposé par l'équipe (ou aucun) : l'IA ne l'invente pas.
  const fichier = activite.genre === "media" ? activite.fichier : "";
  return { activite: sortie.genre === "media" ? { ...sortie, fichier } : sortie, modele: r.modele };
}

/* ------------------------------------------------------------------ relecture critique */

/**
 * Relecture critique du module (modèle de conception), appel séparé de ceux qui ont produit le
 * contenu. Le contexte (formation, déroulé, transposition) est le même préfixe mis en cache.
 */
export async function relireModule(s: SourceStoryboard, message: string, modele: string): Promise<{ relecture: RelectureIA; modele: string }> {
  const r = await appelStructure(RelectureIA, modele, [
    { type: "text", text: contexte(s), cache_control: { type: "ephemeral" } },
    { type: "text", text: message },
  ], "medium", 32000);
  return { relecture: r.sortie, modele: r.modele };
}
