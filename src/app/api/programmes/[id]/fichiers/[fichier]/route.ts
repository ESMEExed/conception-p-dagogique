import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { ErreurSource, lireSupport } from "@/lib/livrables/source";

export const maxDuration = 60;

/**
 * Fichier déposé, avec les droits du programme :
 * - par défaut : téléchargement (lien signé de courte durée) ;
 * - `?apercu=1` : affichage dans le navigateur (PDF, image), sans téléchargement ;
 * - `?apercu=texte` : contenu lu page par page (PowerPoint, Word, texte), pour l'afficher en diapositives.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/programmes/[id]/fichiers/[fichier]">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id, fichier } = await params;
  const supabase = await supabaseServeur();
  const { data: f } = await supabase.from("programme_fichiers").select("nom, chemin").eq("id", fichier).eq("programme_id", id).maybeSingle();
  if (!f) return new Response("Fichier introuvable", { status: 404 });
  const apercu = request.nextUrl.searchParams.get("apercu");

  if (apercu === "texte") {
    const { data: blob } = await supabase.storage.from("livrables").download(f.chemin);
    if (!blob) return Response.json({ erreur: "Fichier introuvable." }, { status: 404 });
    try {
      const { diapos, tronque } = await lireSupport(f.nom, new Uint8Array(await blob.arrayBuffer()));
      return Response.json({ nom: f.nom, diapos, tronque }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      const message = e instanceof ErreurSource ? e.message : "Ce fichier ne peut pas être affiché ; téléchargez-le.";
      return Response.json({ erreur: message }, { status: 422 });
    }
  }

  const { data } = await supabase.storage.from("livrables").createSignedUrl(f.chemin, apercu ? 300 : 60, apercu ? undefined : { download: f.nom });
  if (!data) return new Response("Fichier introuvable", { status: 404 });
  return Response.redirect(data.signedUrl, 302);
}
