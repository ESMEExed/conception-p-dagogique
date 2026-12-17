import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche, nomExportFiche } from "@/lib/programmes";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { pdfDePage } from "@/lib/export/pdf-page";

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
  // Attend la réduction automatique des textes trop longs (cadres fixes de la fiche).
  const pdf = await pdfDePage(request, `/impression/programmes/${id}`, "ficheAjustee");
  if (pdf instanceof Response) return pdf;
  await supabase.rpc("journaliser", { p_action: "export_pdf", p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteTelechargement(nomExportFiche({ ...p, fiche: p.fiche }), "pdf")
        .replace(/^attachment/, request.nextUrl.searchParams.has("apercu") ? "inline" : "attachment"),
      "Cache-Control": "no-store",
    },
  });
}
