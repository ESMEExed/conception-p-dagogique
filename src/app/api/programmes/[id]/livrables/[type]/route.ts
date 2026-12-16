import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { pdfDePage } from "@/lib/export/pdf-page";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { chargerLivrables } from "@/lib/livrables/livrables";
import { supportVersPptx } from "@/lib/export/support-pptx";
import { exercicesVersDocx, memoVersDocx } from "@/lib/export/livrables-docx";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import type { Memo, PartieExercices, PartieSupport } from "@/lib/livrables/schemas";

const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export const maxDuration = 60;

/**
 * Téléchargement d'un livrable généré : support (PowerPoint), fiche mémo ou exercices (Word) ;
 * `?format=pdf` : fiche mémo en PDF au graphisme ESME.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/programmes/[id]/livrables/[type]">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id, type } = await params;
  if (!["support", "memo", "exercices"].includes(type)) return new Response("Livrable inconnu", { status: 404 });
  const supabase = await supabaseServeur();
  const [p, livrables] = await Promise.all([chargerFiche(supabase, id), chargerLivrables(supabase, id).catch(() => ({}))]);
  const l = (livrables as Awaited<ReturnType<typeof chargerLivrables>>)[type as "support"];
  if (!p?.fiche || !l || l.statut !== "pret") return new Response("Livrable pas encore prêt", { status: 404 });

  const d = { titre: p.fiche.titre, reference: p.ref, mentions: p.mentions };
  const base = `${p.ref ?? "Formation"} - ${p.fiche.titre}`;
  let octets: Buffer;
  let nom: string;
  let mime: string;
  if (type === "support") {
    octets = await supportVersPptx({ ...d, duree_jours: p.fiche.duree_jours, plan: l.plan, parties: l.parties as PartieSupport[] });
    [nom, mime] = [`${base} - Support de cours`, PPTX];
  } else if (type === "memo" && request.nextUrl.searchParams.get("format") === "pdf") {
    const pdf = await pdfDePage(request, `/impression/programmes/${id}/memo`);
    if (pdf instanceof Response) return pdf;
    await supabase.rpc("journaliser", { p_action: "export_memo_pdf", p_objet_type: "programme", p_objet_id: id, p_details: {} });
    return new Response(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf",
        "Content-Disposition": enTeteTelechargement(`${base} - Fiche mémo`, "pdf").replace(/^attachment/, request.nextUrl.searchParams.has("apercu") ? "inline" : "attachment"), "Cache-Control": "no-store" },
    });
  } else if (type === "memo") {
    octets = await memoVersDocx(l.parties[0] as Memo, d);
    [nom, mime] = [`${base} - Fiche mémo`, DOCX];
  } else {
    octets = await exercicesVersDocx(l.parties as PartieExercices[], d);
    [nom, mime] = [`${base} - Exercices`, DOCX];
  }
  await supabase.rpc("journaliser", { p_action: `export_${type}`, p_objet_type: "programme", p_objet_id: id, p_details: {} });
  return new Response(new Uint8Array(octets), {
    headers: { "Content-Type": mime, "Content-Disposition": enTeteTelechargement(nom, type === "support" ? "pptx" : "docx"), "Cache-Control": "no-store" },
  });
}
