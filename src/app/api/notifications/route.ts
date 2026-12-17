import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerNotifications, marquerLues } from "@/lib/notifications";

const SANS_CACHE = { "Cache-Control": "no-store" };

/** Centre de notifications : les 30 dernières et le nombre de non lues (RLS : les siennes seulement). */
export async function GET() {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  return Response.json(await chargerNotifications(await supabaseServeur()), { headers: SANS_CACHE });
}

/** Marque comme lues : `{ ids: [...] }`, ou toutes sans `ids`. */
export async function POST(request: NextRequest) {
  if (!(await profilCourant())) return new Response("Non connecté", { status: 401 });
  const corps = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(corps.ids) ? corps.ids.filter((x): x is string => typeof x === "string").slice(0, 100) : undefined;
  const ok = await marquerLues(await supabaseServeur(), ids);
  return Response.json({ ok }, { status: ok ? 200 : 500, headers: SANS_CACHE });
}
