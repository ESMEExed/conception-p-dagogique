import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { marquerLues } from "@/lib/notifications";

/** Ouvre une notification : la marque comme lue, puis mène à ce qui est prêt. */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/notifications/[id]/ouvrir">) {
  if (!(await profilCourant())) return Response.redirect(new URL("/connexion", request.url), 303);
  const { id } = await params;
  const supabase = await supabaseServeur();
  const { data } = await supabase.from("notifications").select("lien").eq("id", id).maybeSingle();
  await marquerLues(supabase, [id]);
  // Lien interne uniquement (contrainte de la table : commence par « / » sans « // »).
  const lien = data?.lien && /^\/[^/]/.test(data.lien) ? data.lien : "/notifications";
  return Response.redirect(new URL(lien, request.url), 303);
}
