import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";
import { DOCUMENTS, RefusDocument, documentElearning, type DocumentElearning } from "@/lib/elearning/documents-serveur";

export const maxDuration = 60;

const texte = (t: string, status: number) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Documents d'accompagnement d'un module e-learning : storyboard (Word), fiche d'information de la
 * formation à distance (Word), guide de mise en ligne (Word), capsules d'ancrage (Word), questions
 * pour Queoval (Excel). Ouverts à qui peut lire le module (les droits de la base filtrent) ; chaque
 * téléchargement est journalisé.
 */
export async function GET(_req: Request, { params }: RouteContext<"/api/elearning/[id]/documents/[doc]">) {
  const profil = await profilCourant();
  if (!profil) return texte("Non connecté", 401);
  const { id, doc } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !(DOCUMENTS as readonly string[]).includes(doc)) return texte("Introuvable", 404);
  const supabase = await supabaseServeur();
  if (!moduleVisible(await reglagesElearning(supabase), profil.role)) return texte("Introuvable", 404);
  try {
    const d = await documentElearning(supabase, id, doc as DocumentElearning);
    await supabase.rpc("journaliser", { p_action: `document_elearning`, p_objet_type: "elearning", p_objet_id: id, p_details: { document: doc } });
    const ext = d.mime.includes("spreadsheet") ? "xlsx" : "docx";
    return new Response(new Uint8Array(d.octets), {
      headers: { "content-type": d.mime, "content-disposition": enTeteTelechargement(d.nom, ext), "cache-control": "no-store" },
    });
  } catch (err) {
    if (err instanceof RefusDocument) return texte(err.message, err.status);
    throw err;
  }
}
