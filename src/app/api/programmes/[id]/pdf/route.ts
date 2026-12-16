import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { lancerNavigateurPdf } from "@/lib/export/navigateur-pdf";

export const maxDuration = 60;

/**
 * Export PDF : la page d'impression est rendue par Chromium avec la session de
 * l'utilisateur (mêmes droits, même rendu qu'à l'écran), au format A4.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/programmes/[id]/pdf">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) return new Response("Programme introuvable", { status: 404 });

  const origine = request.nextUrl.origin;
  let navigateur;
  try {
    navigateur = await lancerNavigateurPdf();
  } catch (e) {
    console.error("Export PDF : Chromium indisponible", e);
    return new Response("Export PDF indisponible sur ce serveur : utilisez « Aperçu impression » puis « Enregistrer au format PDF ».", { status: 503 });
  }
  try {
    const contexte = await navigateur.newContext();
    await contexte.addCookies(request.cookies.getAll().map((c) => ({ name: c.name, value: c.value, url: origine })));
    const page = await contexte.newPage();
    const reponse = await page.goto(`${origine}/impression/programmes/${id}`, { waitUntil: "networkidle" });
    if (!reponse?.ok()) return new Response("Rendu de la fiche impossible", { status: 502 });
    await page.evaluate(() => document.fonts.ready);
    // Attend la réduction automatique des textes trop longs (cadres fixes de la fiche).
    await page.waitForFunction(() => document.documentElement.dataset.ficheAjustee === "1", undefined, { timeout: 5000 }).catch(() => {});
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    await supabase.rpc("journaliser", { p_action: "export_pdf", p_objet_type: "programme", p_objet_id: id, p_details: {} });
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": enTeteTelechargement(`${p.ref ?? "Fiche"} - ${p.fiche.titre}`, "pdf"),
        "Cache-Control": "no-store",
      },
    });
  } finally {
    await navigateur.close();
  }
}
