import { supabaseService } from "@/lib/supabase/server";
import { chargerCoursLecteur } from "@/lib/elearning/donnees";
import { pageLecteur } from "@/lib/elearning/lecteur";
import { empreinteJeton, jetonBienForme } from "@/lib/elearning/apercu";
import { apercuValable } from "@/lib/elearning/editeur";
import { cspLecteur } from "@/lib/elearning/medias";
import { origineMedias, urlsMedias } from "@/lib/elearning/medias-serveur";

const page = (titre: string, texte: string, status: number) =>
  new Response(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titre}</title></head><body><main><h1>${titre}</h1><p>${texte}</p></main></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "content-security-policy": "default-src 'none'" } },
  );

/**
 * Aperçu protégé d'un module e-learning, sans compte : lien à jeton (aléatoire, expirant,
 * révocable), lecture seule, dans le vrai lecteur. Rien n'est enregistré ni transmis.
 */
export async function GET(_: Request, { params }: RouteContext<"/apercu-elearning/[jeton]">) {
  const { jeton } = await params;
  const refus = () => page("Lien d’aperçu invalide", "Ce lien a expiré, a été révoqué ou n’existe pas. Demandez un nouveau lien à l’équipe ESME.", 404);
  if (!jetonBienForme(jeton)) return refus();
  const service = supabaseService();
  const { data: l } = await service.from("elearning_apercus").select("elearning_id, expire_le, revoque").eq("jeton_hash", empreinteJeton(jeton)).maybeSingle();
  if (!l || !apercuValable(l, Date.now())) return refus();
  const cours = await chargerCoursLecteur(service, l.elearning_id, { apercu: true });
  if (!cours) return refus();
  // Aucun identifiant interne dans la page : des identifiants lisibles (M1-E3…)
  const lisible = { ...cours, id: "apercu", medias: { urls: await urlsMedias(service, l.elearning_id, cours) }, modules: cours.modules.map((m) => ({ ...m, ecrans: m.ecrans.map((e) => ({ ...e, id: e.ident })) })) };
  return new Response(pageLecteur(lisible, "/elearning-lecteur/"), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex",
      "referrer-policy": "no-referrer",
      "content-security-policy": cspLecteur(origineMedias()),
    },
  });
}
