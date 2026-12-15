import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/** Repli côté serveur si le modèle décline une requête (refus de sécurité). */
export const BETA_REPLI = "server-side-fallback-2026-07-01";

/** Modèles qui acceptent le repli côté serveur ; Haiku n'en a pas. */
export function repliDisponible(modele: string): boolean {
  return !modele.startsWith("claude-haiku");
}

/** Options de repli à ajouter à une requête (vides si le modèle ne les prend pas). */
export function optionsRepli(modele: string): { betas?: string[]; fallbacks?: "default" } {
  return repliDisponible(modele) ? { betas: [BETA_REPLI], fallbacks: "default" } : {};
}

export const MODELES_PAR_DEFAUT = { conception: "claude-opus-5-5", courant: "claude-sonnet-5-5" } as const;
export type UsageModele = keyof typeof MODELES_PAR_DEFAUT;

export function iaConfiguree(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
/** La clé est lue dans l'environnement (ANTHROPIC_API_KEY), jamais dans le code. */
export function clientIA(): Anthropic {
  if (!iaConfiguree()) {
    throw new ErreurIA("La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur.", "configuration");
  }
  client ??= new Anthropic({ maxRetries: 3, timeout: 10 * 60 * 1000 });
  return client;
}

export class ErreurIA extends Error {
  constructor(
    message: string,
    readonly code: "configuration" | "refus" | "tronque" | "format" | "api",
  ) {
    super(message);
  }
}

/** Traduit les erreurs du SDK en messages compréhensibles par l'équipe. */
export function messageErreurIA(e: unknown): string {
  if (e instanceof ErreurIA) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "Clé API Anthropic refusée : vérifiez ANTHROPIC_API_KEY.";
  if (e instanceof Anthropic.RateLimitError) return "Limite de débit de l’API atteinte : réessayez dans une minute.";
  if (e instanceof Anthropic.APIConnectionError) return "Impossible de joindre l’API Anthropic (réseau).";
  if (e instanceof Anthropic.APIError) return `Erreur de l’API Anthropic (${e.status ?? "?"}) : ${e.message}`;
  if (e instanceof Error) return e.message;
  return "Erreur inattendue pendant la génération.";
}
