import { enregistrerClient, ErreurOAuth } from "@/lib/mcp/oauth";
import { CORS, options } from "@/lib/mcp/cors";

/** Enregistrement dynamique d'un client OAuth (RFC 7591), utilisé par claude.ai à la première connexion. */
export async function POST(request: Request) {
  try {
    const corps = await request.json().catch(() => null);
    return Response.json(await enregistrerClient(corps), { status: 201, headers: CORS });
  } catch (e) {
    if (e instanceof ErreurOAuth) return Response.json({ error: e.code, error_description: e.message }, { status: 400, headers: CORS });
    console.error("[oauth register]", e);
    return Response.json({ error: "server_error" }, { status: 500, headers: CORS });
  }
}
export const OPTIONS = options;
