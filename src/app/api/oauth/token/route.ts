import { echangerCode, ErreurOAuth } from "@/lib/mcp/oauth";
import { CORS, options } from "@/lib/mcp/cors";

/** Échange du code d'autorisation (PKCE) contre un jeton personnel ESME Forge. */
export async function POST(request: Request) {
  const type = request.headers.get("content-type") ?? "";
  const p = type.includes("application/json")
    ? ((await request.json().catch(() => ({}))) as Record<string, string>)
    : Object.fromEntries(new URLSearchParams(await request.text()));
  try {
    const jeton = await echangerCode(p);
    return Response.json(jeton, { headers: { ...CORS, "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof ErreurOAuth) return Response.json({ error: e.code, error_description: e.message }, { status: 400, headers: { ...CORS, "Cache-Control": "no-store" } });
    console.error("[oauth token]", e);
    return Response.json({ error: "server_error" }, { status: 500, headers: CORS });
  }
}
export const OPTIONS = options;
