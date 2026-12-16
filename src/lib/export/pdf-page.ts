import "server-only";
import type { NextRequest } from "next/server";
import { lancerNavigateurPdf } from "./navigateur-pdf";

/**
 * Rend une page d'impression de l'application en PDF avec Chromium, avec la session de
 * l'utilisateur (mêmes droits, même rendu qu'à l'écran). Le format (A4 portrait ou paysage)
 * est celui que la page déclare dans sa règle CSS `@page`.
 * `attendre` : attribut `data-*` de <html> qui signale que la page a fini sa mise en page.
 */
export async function pdfDePage(request: NextRequest, chemin: string, attendre?: string): Promise<Uint8Array | Response> {
  const origine = request.nextUrl.origin;
  let navigateur;
  try {
    navigateur = await lancerNavigateurPdf();
  } catch (e) {
    console.error("Export PDF : Chromium indisponible", e);
    return new Response("Export PDF indisponible sur ce serveur : utilisez l’aperçu puis « Enregistrer au format PDF ».", { status: 503 });
  }
  try {
    const contexte = await navigateur.newContext();
    await contexte.addCookies(request.cookies.getAll().map((c) => ({ name: c.name, value: c.value, url: origine })));
    const page = await contexte.newPage();
    const reponse = await page.goto(`${origine}${chemin}`, { waitUntil: "networkidle" });
    if (!reponse?.ok()) return new Response("Rendu du document impossible", { status: 502 });
    await page.evaluate(() => document.fonts.ready);
    if (attendre) await page.waitForFunction((a) => document.documentElement.dataset[a] === "1", attendre, { timeout: 5000 }).catch(() => {});
    return new Uint8Array(await page.pdf({ printBackground: true, preferCSSPageSize: true }));
  } finally {
    await navigateur.close();
  }
}
