import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authentifier, clientUtilisateur, jetonDeLEnTete } from "@/lib/mcp/jetons";
import { creerServeurMcp } from "@/lib/mcp/serveur";
import { base } from "@/lib/mcp/oauth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const nonAutorise = () =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message: "Jeton ESME Forge manquant, invalide, révoqué ou expiré. Connectez Claude (OAuth) ou créez un jeton dans ESME Forge, page « Accès Claude (MCP) »." }, id: null },
    { status: 401, headers: { "WWW-Authenticate": `Bearer realm="esme-forge", resource_metadata="${base()}/.well-known/oauth-protected-resource"` } },
  );

/**
 * Serveur MCP (Streamable HTTP, sans état) : authentification par jeton personnel
 * (« Authorization: Bearer forge_… »), puis un serveur par requête qui agit avec la
 * session Supabase du propriétaire du jeton (RLS de son rôle).
 */
async function traiter(request: Request): Promise<Response> {
  const jeton = jetonDeLEnTete(request.headers.get("authorization"));
  if (!jeton) return nonAutorise();
  const identite = await authentifier(jeton);
  if (!identite) return nonAutorise();

  const supabase = await clientUtilisateur(identite);
  const serveur = creerServeurMcp(supabase, identite);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await serveur.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    // En mode JSON, la réponse est complète : on libère le serveur
    void serveur.close();
  }
}

export const POST = traiter;

// Sans état : pas de flux de notifications ni de session à fermer
export function GET() {
  return Response.json({ jsonrpc: "2.0", error: { code: -32000, message: "Méthode non autorisée : utilisez POST." }, id: null }, { status: 405, headers: { Allow: "POST" } });
}
export const DELETE = GET;
