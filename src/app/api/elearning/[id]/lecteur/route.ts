import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerCoursLecteur, reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";
import { pageLecteur } from "@/lib/elearning/lecteur";

/**
 * Aperçu de travail du module e-learning, dans le vrai lecteur (le même que dans le paquet
 * SCORM). Droits de la session (RLS) ; rien n'est transmis à une plateforme.
 * `?ecran=<id>` ouvre directement un écran.
 */
export async function GET(_: Request, { params }: RouteContext<"/api/elearning/[id]/lecteur">) {
  const profil = await profilCourant();
  if (!profil) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Introuvable", { status: 404 });
  const supabase = await supabaseServeur();
  if (!moduleVisible(await reglagesElearning(supabase), profil.role)) return new Response("Introuvable", { status: 404 });
  const cours = await chargerCoursLecteur(supabase, id, { apercu: true });
  if (!cours) return new Response("Introuvable", { status: 404 });
  return new Response(pageLecteur(cours, "/elearning-lecteur/"), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
      // Le lecteur n'a besoin que de ses propres fichiers : aucune ressource externe.
      "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'none'",
    },
  });
}
