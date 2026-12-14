import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { ETAPE_QUIZ_ACQUIS, ETAPE_QUIZ_POSITIONNEMENT } from "@/lib/pipeline/etapes";
import { quizVersXlsx } from "@/lib/pipeline/exports";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import type { Quiz } from "@/lib/pipeline/schemas";

/** Quiz de positionnement (PROMPT16) et d'évaluation des acquis (PROMPT17), un onglet chacun. */
export async function GET(_: Request, { params }: RouteContext<"/api/programmes/[id]/quiz">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerPipeline(supabase, id);
  if (!p?.programme.fiche) return new Response("Programme introuvable", { status: 404 });
  const pos = sortieExportable<Quiz>(p, ETAPE_QUIZ_POSITIONNEMENT);
  const acq = sortieExportable<Quiz>(p, ETAPE_QUIZ_ACQUIS);
  for (const r of [pos, acq]) {
    if ("erreur" in r) return new Response(r.erreur, { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  const { fiche, ref } = p.programme;
  const octets = await quizVersXlsx(
    { positionnement: "sortie" in pos ? pos.sortie : undefined, acquis: "sortie" in acq ? acq.sortie : undefined },
    fiche.objectifs,
  );
  await supabase.rpc("journaliser", { p_action: "export_quiz", p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(octets), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": enTeteTelechargement(`Quiz - ${ref ?? ""} ${fiche.titre}`, "xlsx"),
      "Cache-Control": "no-store",
    },
  });
}
