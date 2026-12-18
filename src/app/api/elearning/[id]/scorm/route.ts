import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";
import { chargerCoursLecteur, chargerElearning, reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";
import { controlesExport, coursDuModule, nomSur, type VersionScorm } from "@/lib/elearning/scorm";
import { paquetScorm } from "@/lib/elearning/paquet-scorm";
import { contenuMedias } from "@/lib/elearning/medias-serveur";
import { BUCKET_MEDIAS, TAILLE_MAX_REPONSE } from "@/lib/elearning/medias";

const texte = (t: string, status: number) => new Response(t, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Paquet SCORM du module : 1.2 par défaut, `?version=2004` pour SCORM 2004 3e édition ;
 * `?module=2` : un seul module. Réservé à l'équipe, une fois le
 * contrôle qualité validé et sans point bloquant. Les médias déposés sont inclus ; un paquet
 * trop lourd pour une réponse directe passe par le stockage privé (lien signé de 10 minutes).
 * Chaque export est journalisé.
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
  if (!c.e.validations.controle) return texte("Validez d’abord le contrôle qualité (étape « Contrôle et export »).", 409);
  let cours = (await chargerCoursLecteur(supabase, id, { apercu: false }))!;
  const url = new URL(req.url);
  const v = url.searchParams.get("version") ?? "12";
  if (v !== "12" && v !== "2004") return texte("Version SCORM inconnue (12 ou 2004).", 400);
  const version: VersionScorm = v;
  const n = url.searchParams.get("module");
  if (n !== null) {
    const num = Number(n);
    if (!Number.isInteger(num) || num < 1 || num > cours.modules.length) return texte("Module inconnu.", 400);
    cours = coursDuModule(cours, num);
  }
  const bloquants = controlesExport(cours, version).filter((x) => x.niveau === "bloquant");
  if (bloquants.length) return texte(bloquants.map((b) => b.message).join("\n"), 409);
  const medias = await contenuMedias(supabase, id, cours);
  if (medias.manquants.length) return texte(`Média(s) introuvable(s) dans le stockage : ${medias.manquants.join(", ")}. Déposez-les à nouveau ou retirez-les.`, 409);
  const zip = await paquetScorm(cours, medias.fichiers, version);
  await supabase.rpc("journaliser", { p_action: `export_scorm${version}`, p_objet_type: "elearning", p_objet_id: id, p_details: { module: n === null ? null : Number(n), medias: Object.keys(medias.fichiers).length } });
  const nom = `${nomSur(cours.titre)}-scorm${version}`; // le titre d’un module seul le nomme déjà
  if (zip.byteLength > TAILLE_MAX_REPONSE) {
    // Trop lourd pour une réponse de fonction : dépôt dans le stockage privé, puis lien signé.
    const chemin = `${id}/exports/${nom}.zip`;
    const envoi = await supabase.storage.from(BUCKET_MEDIAS).upload(chemin, zip, { contentType: "application/zip", upsert: true });
    if (envoi.error) return texte("Le paquet est prêt mais n’a pas pu être déposé pour téléchargement. Réessayez.", 500);
    const { data } = await supabase.storage.from(BUCKET_MEDIAS).createSignedUrl(chemin, 600, { download: `${nom}.zip` });
    if (!data?.signedUrl) return texte("Lien de téléchargement indisponible. Réessayez.", 500);
    return new Response(null, { status: 303, headers: { location: data.signedUrl, "cache-control": "no-store" } });
  }
  return new Response(new Uint8Array(zip), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": enTeteTelechargement(nom, "zip"),
      "cache-control": "no-store",
    },
  });
}
