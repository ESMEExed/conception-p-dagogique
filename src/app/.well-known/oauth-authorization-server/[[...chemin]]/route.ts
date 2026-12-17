import { metadonneesServeur } from "@/lib/mcp/oauth";
import { CORS, options } from "@/lib/mcp/cors";

/** Métadonnées du serveur d'autorisation (RFC 8414). */
export function GET() {
  return Response.json(metadonneesServeur(), { headers: CORS });
}
export const OPTIONS = options;
