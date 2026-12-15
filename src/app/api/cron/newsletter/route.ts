import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { supabaseService } from "@/lib/supabase/server";
import { autoriseCron } from "@/lib/veille/cron";
import { modeles } from "@/lib/programmes";
import { creerNewsletter, NewsletterImpossible } from "@/lib/newsletter/newsletter";
import { periodeTrimestre } from "@/lib/newsletter/regles";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Newsletter trimestrielle planifiée (vercel.json) : rédige un BROUILLON à partir de la
 * veille du trimestre écoulé. Rien n'est publié sans relecture par l'équipe.
 */
export async function GET(request: Request) {
  if (!autoriseCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ erreur: "Non autorisé" }, { status: 401 });
  }
  if (!iaConfiguree()) {
    return Response.json({ erreur: "ANTHROPIC_API_KEY n’est pas configurée : newsletter non rédigée." }, { status: 503 });
  }
  const supabase = supabaseService();
  try {
    const m = await modeles(supabase);
    const r = await creerNewsletter(supabase, periodeTrimestre(new Date()), { modele: m.conception });
    return Response.json(r);
  } catch (e) {
    const impossible = e instanceof NewsletterImpossible;
    return Response.json({ erreur: impossible ? e.message : messageErreurIA(e) }, { status: impossible ? 200 : 502 });
  }
}
