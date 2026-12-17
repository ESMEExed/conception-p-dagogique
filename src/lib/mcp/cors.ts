/** En-têtes CORS des points d'entrée OAuth publics (découverte, enregistrement, jeton). */
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
};
export const options = () => new Response(null, { status: 204, headers: CORS });
