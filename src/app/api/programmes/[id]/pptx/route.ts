import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche, nomExportFiche } from "@/lib/programmes";
import { ficheVersPptx } from "@/lib/export/pptx";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";

/** Export PowerPoint (.pptx) de la fiche, sur le modèle « Fiche Prog » lui-même (modifiable). */
export async function GET(_: Request, { params }: RouteContext<"/api/programmes/[id]/pptx">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) return new Response("Programme introuvable", { status: 404 });

  const pptx = await ficheVersPptx(p.fiche, p.ref, p.mentions, p.majLe);
  await supabase.rpc("journaliser", { p_action: "export_pptx", p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(pptx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": enTeteTelechargement(nomExportFiche({ ...p, fiche: p.fiche }), "pptx"),
      "Cache-Control": "no-store",
    },
  });
}
