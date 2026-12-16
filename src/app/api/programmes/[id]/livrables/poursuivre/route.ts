import { profilCourant } from "@/lib/auth";
import { poursuivreEnArrierePlan } from "@/lib/livrables/arriere-plan";

// Chaque relais rédige un ou deux modules en arrière-plan.
export const maxDuration = 300;

/** Relais de la génération des livrables (appelé par le relais précédent, même session). */
export async function POST(_: Request, { params }: RouteContext<"/api/programmes/[id]/livrables/poursuivre">) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const { id } = await params;
  await poursuivreEnArrierePlan(id);
  return new Response(null, { status: 202 });
}
