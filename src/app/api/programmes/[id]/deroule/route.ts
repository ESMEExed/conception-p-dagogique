import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { pdfDePage } from "@/lib/export/pdf-page";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { derouleVersXlsx } from "@/lib/pipeline/exports";
import { chargerDeroule } from "@/lib/deroule/deroule";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Déroulé pédagogique au format du déroulé type ESME : le déroulé de référence (modifié par
 * l'équipe, sinon celui du pipeline, sinon le déroulé de départ construit depuis la fiche).
 * En Excel par défaut ; `?format=pdf` : PDF au graphisme ESME (A4 paysage).
 */
export const maxDuration = 60;

export async function GET(request: NextRequest, { params }: RouteContext<"/api/programmes/[id]/deroule">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const d = await chargerDeroule(supabase, id);
  if (!d) return new Response("Programme introuvable", { status: 404 });
  const { fiche, reference: ref, deroule, origine } = d;

  if (request.nextUrl.searchParams.get("format") === "pdf") {
    const pdf = await pdfDePage(request, `/impression/programmes/${id}/deroule`);
    if (pdf instanceof Response) return pdf;
    await supabase.rpc("journaliser", { p_action: "export_deroule_pdf", p_objet_type: "programme", p_objet_id: id, p_details: { source: origine } });
    const disposition = enTeteTelechargement(`Déroulé - ${ref ?? ""} ${fiche.titre}`, "pdf");
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": request.nextUrl.searchParams.has("apercu") ? disposition.replace(/^attachment/, "inline") : disposition, "Cache-Control": "no-store" },
    });
  }

  const octets = await derouleVersXlsx(deroule, { ref, fiche, dureeHeures: heuresDe(fiche.duree_jours), date: new Date() });
  await supabase.rpc("journaliser", { p_action: "export_deroule", p_objet_type: "programme", p_objet_id: id, p_details: { source: origine } });
  return new Response(new Uint8Array(octets), {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": enTeteTelechargement(`Déroulé - ${ref ?? ""} ${fiche.titre}`, "xlsx"),
      "Cache-Control": "no-store",
    },
  });
}
