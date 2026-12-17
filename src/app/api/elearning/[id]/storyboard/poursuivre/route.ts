import { profilCourant } from "@/lib/auth";
import { storyboardEnArrierePlan } from "@/lib/elearning/storyboard-arriere-plan";

// Chaque relais rédige les écrans d'un ou deux modules en arrière-plan.
export const maxDuration = 300;

/** Relais de la rédaction du storyboard (appelé par le relais précédent, même session). */
export async function POST(req: Request, { params }: RouteContext<"/api/elearning/[id]/storyboard/poursuivre">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const lancement = new URL(req.url).searchParams.get("lancement");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !lancement) return new Response("Requête invalide", { status: 400 });
  // Les droits sont ceux de la session (RLS) ; une tâche relancée entre-temps n'est pas poursuivie.
  await storyboardEnArrierePlan(id, lancement);
  return new Response(null, { status: 202 });
}
