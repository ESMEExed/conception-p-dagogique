import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { chargerCoursLecteur, chargerElearning, reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";
import { controlesExport, coursDuModule, nomSur } from "@/lib/elearning/scorm";
import { paquetScorm12 } from "@/lib/elearning/paquet-scorm";

const texte = (t: string, status: number) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Paquet SCORM 1.2 du module (`?module=2` : un seul module). Réservé à l'équipe, une fois le
 * storyboard validé et sans point bloquant. Chaque export est journalisé.
 */
export async function GET(req: Request, { params }: RouteContext<"/api/elearning/[id]/scorm">) {
  const profil = await profilCourant();
  if (!profil) return texte("Non connecté", 401);
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return texte("Introuvable", 404);
  const supabase = await supabaseServeur();
  if (!moduleVisible(await reglagesElearning(supabase), profil.role)) return texte("Introuvable", 404);
  if (!estEquipe(profil.role)) return texte("Seuls l’administration et les concepteurs exportent un e-learning.", 403);
  const c = await chargerElearning(supabase, id);
  if (!c) return texte("Introuvable", 404);
  if (!c.e.validations.storyboard) return texte("Validez d’abord le storyboard.", 409);
  let cours = (await chargerCoursLecteur(supabase, id, { apercu: false }))!;
  const n = new URL(req.url).searchParams.get("module");
  if (n !== null) {
    const num = Number(n);
    if (!Number.isInteger(num) || num < 1 || num > cours.modules.length) return texte("Module inconnu.", 400);
    cours = coursDuModule(cours, num);
  }
  const bloquants = controlesExport(cours).filter((x) => x.niveau === "bloquant");
  if (bloquants.length) return texte(bloquants.map((b) => b.message).join("\n"), 409);
  const zip = await paquetScorm12(cours);
  await supabase.rpc("journaliser", { p_action: "export_scorm12", p_objet_type: "elearning", p_objet_id: id, p_details: { module: n === null ? null : Number(n) } });
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": enTeteTelechargement(`${nomSur(cours.titre)}-scorm12`, "zip"),
      "cache-control": "no-store",
    },
  });
}
