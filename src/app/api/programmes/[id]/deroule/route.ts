import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { pdfDePage } from "@/lib/export/pdf-page";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";
import { derouleVersXlsx } from "@/lib/pipeline/exports";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import type { Deroule } from "@/lib/pipeline/schemas";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/**
 * Déroulé pédagogique au format du déroulé type ESME : celui du pipeline (étape PROMPT15)
 * s'il est terminé, sinon le déroulé de départ construit à partir de la fiche.
 * En Excel par défaut ; `?format=pdf` : PDF au graphisme ESME (A4 paysage).
 */
export const maxDuration = 60;

export async function GET(request: NextRequest, { params }: RouteContext<"/api/programmes/[id]/deroule">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerPipeline(supabase, id);
  if (!p?.programme.fiche) return new Response("Programme introuvable", { status: 404 });
  const { fiche, ref, thematique } = p.programme;
  const r = sortieExportable<Deroule>(p, ETAPE_DEROULE);
  const pipeline = !("erreur" in r);
  const deroule = pipeline ? r.sortie : derouleDeDepart(fiche, thematique);

  if (request.nextUrl.searchParams.get("format") === "pdf") {
    const pdf = await pdfDePage(request, `/impression/programmes/${id}/deroule`);
    if (pdf instanceof Response) return pdf;
    await supabase.rpc("journaliser", { p_action: "export_deroule_pdf", p_objet_type: "programme", p_objet_id: id, p_details: { source: pipeline ? "pipeline" : "fiche" } });
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": enTeteTelechargement(`Déroulé - ${ref ?? ""} ${fiche.titre}`, "pdf"), "Cache-Control": "no-store" },
    });
  }

  const octets = await derouleVersXlsx(deroule, { ref, fiche, dureeHeures: heuresDe(fiche.duree_jours), date: new Date() });
  await supabase.rpc("journaliser", { p_action: "export_deroule", p_objet_type: "programme", p_objet_id: id, p_details: { source: pipeline ? "pipeline" : "fiche" } });
  return new Response(new Uint8Array(octets), {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": enTeteTelechargement(`Déroulé - ${ref ?? ""} ${fiche.titre}`, "xlsx"),
      "Cache-Control": "no-store",
    },
  });
}
