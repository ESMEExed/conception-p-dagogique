import { iaConfiguree } from "@/lib/ia/client";
import { supabaseService } from "@/lib/supabase/server";
import { autoriseCron } from "@/lib/veille/cron";
import { executerVeille } from "@/lib/veille/veille";

// Les cinq flux actifs tournent en parallèle ; chacun fait quelques recherches et lectures web.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Veille hebdomadaire planifiée (vercel.json) : lance les cinq flux actifs avec le client
 * service, car aucune session utilisateur n'existe. Chaque lancement est consigné
 * dans veille_executions.
 */
export async function GET(request: Request) {
  if (!autoriseCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ erreur: "Non autorisé" }, { status: 401 });
  }
  if (!iaConfiguree()) {
    return Response.json({ erreur: "ANTHROPIC_API_KEY n’est pas configurée : veille non lancée." }, { status: 503 });
  }
  const bilans = await executerVeille(supabaseService(), undefined, { declencheur: "cron" });
  const echec = bilans.every((b) => b.statut === "echec");
  return Response.json(
    { bilans: bilans.map(({ rejetes, ...b }) => ({ ...b, rejetes: rejetes.length })) },
    { status: echec ? 502 : 200 },
  );
}
