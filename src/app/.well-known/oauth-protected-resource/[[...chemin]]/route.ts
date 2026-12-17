import { metadonneesRessource } from "@/lib/mcp/oauth";
import { CORS, options } from "@/lib/mcp/cors";

/** Métadonnées de la ressource protégée (RFC 9728) : où Claude doit demander l'autorisation. */
export function GET() {
  return Response.json(metadonneesRessource(), { headers: CORS });
}
export const OPTIONS = options;
