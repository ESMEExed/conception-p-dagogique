import "server-only";
import { chromium, type Browser } from "playwright-core";

/**
 * Chromium utilisé pour l'export PDF.
 * - `PDF_CHROMIUM_PATH` : chemin explicite d'un Chromium (serveur dédié) ;
 * - sur Vercel (ou avec `PDF_CHROMIUM=serverless`) : Chromium allégé de `@sparticuz/chromium`,
 *   décompressé dans /tmp au premier appel (environ une seconde) ;
 * - sinon : le Chromium installé avec Playwright (poste de développement).
 */
export function modeChromium(env: Record<string, string | undefined> = process.env): "chemin" | "serverless" | "local" {
  if (env.PDF_CHROMIUM_PATH) return "chemin";
  if (env.PDF_CHROMIUM === "serverless" || env.VERCEL) return "serverless";
  return "local";
}

export async function lancerNavigateurPdf(): Promise<Browser> {
  const mode = modeChromium();
  if (mode === "chemin") return chromium.launch({ executablePath: process.env.PDF_CHROMIUM_PATH });
  if (mode === "serverless") {
    const { default: serverless } = await import("@sparticuz/chromium");
    return chromium.launch({ executablePath: await serverless.executablePath(), args: serverless.args, headless: true });
  }
  return chromium.launch();
}
