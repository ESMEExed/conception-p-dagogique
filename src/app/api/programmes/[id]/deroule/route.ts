import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";
import { derouleVersXlsx } from "@/lib/pipeline/exports";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import type { Deroule } from "@/lib/pipeline/schemas";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Déroulé pédagogique détaillé (étape PROMPT15) au format du déroulé type ESME. */
export async function GET(_: Request, { params }: RouteContext<"/api/programmes/[id]/deroule">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerPipeline(supabase, id);
  if (!p?.programme.fiche) return new Response("Programme introuvable", { status: 404 });
  const r = sortieExportable<Deroule>(p, ETAPE_DEROULE);
  if ("erreur" in r) return new Response(r.erreur, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });

  const { fiche, ref } = p.programme;
  const octets = await derouleVersXlsx(r.sortie, { ref, fiche, dureeHeures: heuresDe(fiche.duree_jours), date: new Date() });
  await supabase.rpc("journaliser", { p_action: "export_deroule", p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(octets), {
    headers: {
      "Content-Type": XLSX,
      "Content-Disposition": enTeteTelechargement(`Déroulé - ${ref ?? ""} ${fiche.titre}`, "xlsx"),
      "Cache-Control": "no-store",
    },
  });
}
