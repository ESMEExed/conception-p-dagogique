import { profilCourant } from "@/lib/auth";
import { productionEnArrierePlan } from "@/lib/elearning/production-arriere-plan";

// Chaque relais produit les activités d'un ou deux modules en arrière-plan.
export const maxDuration = 300;

/** Relais de la production des activités (appelé par le relais précédent, même session). */
export async function POST(req: Request, { params }: RouteContext<"/api/elearning/[id]/production/poursuivre">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  const lancement = new URL(req.url).searchParams.get("lancement");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !lancement) return new Response("Requête invalide", { status: 400 });
  await productionEnArrierePlan(id, lancement);
  return new Response(null, { status: 202 });
}
