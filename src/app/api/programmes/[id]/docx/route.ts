import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche, nomExportFiche } from "@/lib/programmes";
import { ficheVersDocx } from "@/lib/export/docx";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";

/** Export Word (.docx) de la fiche, au modèle « Fiche Prog » recto-verso. */
export async function GET(_: Request, { params }: RouteContext<"/api/programmes/[id]/docx">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) return new Response("Programme introuvable", { status: 404 });

  const docx = await ficheVersDocx(p.fiche, p.ref, p.mentions, p.majLe);
  await supabase.rpc("journaliser", { p_action: "export_docx", p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": enTeteTelechargement(nomExportFiche({ ...p, fiche: p.fiche }), "docx"),
      "Cache-Control": "no-store",
    },
  });
}
