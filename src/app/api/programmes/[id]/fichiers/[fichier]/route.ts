import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";

/** Téléchargement d'un fichier déposé : lien signé de courte durée, droits du programme. */
export async function GET(_: Request, { params }: RouteContext<"/api/programmes/[id]/fichiers/[fichier]">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id, fichier } = await params;
  const supabase = await supabaseServeur();
  const { data: f } = await supabase.from("programme_fichiers").select("nom, chemin").eq("id", fichier).eq("programme_id", id).maybeSingle();
  if (!f) return new Response("Fichier introuvable", { status: 404 });
  const { data } = await supabase.storage.from("livrables").createSignedUrl(f.chemin, 60, { download: f.nom });
  if (!data) return new Response("Fichier introuvable", { status: 404 });
  return Response.redirect(data.signedUrl, 302);
}
