import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { SITE_URL } from "@/lib/env";
import { supabaseService } from "@/lib/supabase/server";
import { genererJeton, hacher } from "./jetons";

/**
 * Serveur d'autorisation OAuth 2.1 minimal pour connecter Claude (claude.ai, Claude Desktop)
 * au serveur MCP : métadonnées, enregistrement dynamique des clients, code d'autorisation
 * avec PKCE (S256 obligatoire), échange contre un jeton personnel ESME Forge.
 */

export const base = () => SITE_URL.replace(/\/$/, "");
export const RESSOURCE_MCP = () => `${base()}/api/mcp`;
/** Durée de validité du jeton remis à Claude ; il reste révocable à tout moment. */
export const JOURS_JETON_OAUTH = 90;
const CODE_MS = 5 * 60 * 1000;

export class ErreurOAuth extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export function metadonneesRessource() {
  return { resource: RESSOURCE_MCP(), authorization_servers: [base()], bearer_methods_supported: ["header"], resource_name: "ESME Forge" };
}

export function metadonneesServeur() {
  return {
    issuer: base(),
    authorization_endpoint: `${base()}/oauth/autoriser`,
    token_endpoint: `${base()}/api/oauth/token`,
    registration_endpoint: `${base()}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["mcp"],
  };
}

/** Adresse de retour acceptable : https, ou http sur la machine locale (clients de bureau). */
export function redirectionValide(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

export async function enregistrerClient(corps: unknown) {
  const c = (corps ?? {}) as { redirect_uris?: unknown; client_name?: unknown };
  const uris = Array.isArray(c.redirect_uris) ? c.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || uris.length > 10 || !uris.every(redirectionValide)) {
    throw new ErreurOAuth("invalid_redirect_uri", "Adresses de retour invalides : https obligatoire (ou http://localhost).");
  }
  const nom = typeof c.client_name === "string" ? c.client_name.slice(0, 80) : "";
  const client_id = `forge_client_${randomBytes(18).toString("base64url")}`;
  const { error } = await supabaseService().from("oauth_clients").insert({ client_id, nom, redirect_uris: uris });
  if (error) throw new Error(error.message);
  return {
    client_id, client_name: nom, redirect_uris: uris,
    grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none",
    client_id_issued_at: Math.floor(Date.now() / 1000),
  };
}

export type DemandeAutorisation = {
  client_id: string; redirect_uri: string; code_challenge: string; code_challenge_method: string;
  state?: string; response_type: string; resource?: string;
};

/** Vérifie une demande d'autorisation ; renvoie le client (nom affiché à l'écran de consentement). */
export async function verifierDemande(d: Partial<DemandeAutorisation>): Promise<{ nom: string; redirect_uri: string }> {
  if (!d.client_id) throw new ErreurOAuth("invalid_request", "Client inconnu.");
  const { data: c } = await supabaseService().from("oauth_clients").select("nom, redirect_uris").eq("client_id", d.client_id).maybeSingle();
  if (!c) throw new ErreurOAuth("invalid_client", "Client inconnu : reconnectez Claude.");
  if (!d.redirect_uri || !(c.redirect_uris as string[]).includes(d.redirect_uri)) throw new ErreurOAuth("invalid_request", "Adresse de retour non enregistrée.");
  if (d.response_type !== "code") throw new ErreurOAuth("unsupported_response_type", "Seul le code d’autorisation est pris en charge.");
  if (d.code_challenge_method !== "S256" || !d.code_challenge || !/^[A-Za-z0-9_-]{43,128}$/.test(d.code_challenge)) {
    throw new ErreurOAuth("invalid_request", "PKCE (S256) obligatoire.");
  }
  if (d.resource && d.resource.replace(/\/$/, "") !== RESSOURCE_MCP()) throw new ErreurOAuth("invalid_target", "Ressource inconnue.");
  return { nom: (c.nom as string) || "Claude", redirect_uri: d.redirect_uri };
}

/** Crée le code d'autorisation (usage unique, 5 minutes) pour l'utilisateur connecté. */
export async function creerCode(d: DemandeAutorisation, profilId: string): Promise<string> {
  await verifierDemande(d);
  const code = `forge_code_${randomBytes(32).toString("base64url")}`;
  const { error } = await supabaseService().from("oauth_codes").insert({
    hash: hacher(code), client_id: d.client_id, profil_id: profilId, redirect_uri: d.redirect_uri,
    code_challenge: d.code_challenge, expire_le: new Date(Date.now() + CODE_MS).toISOString(),
  });
  if (error) throw new Error(error.message);
  return code;
}

export const challengeDe = (verifier: string) => createHash("sha256").update(verifier, "ascii").digest("base64url");

/** Échange un code contre un jeton personnel ESME Forge (créé au nom de l'utilisateur qui a autorisé). */
export async function echangerCode(p: { grant_type?: string; code?: string; redirect_uri?: string; client_id?: string; code_verifier?: string }) {
  if (p.grant_type !== "authorization_code") throw new ErreurOAuth("unsupported_grant_type", "Seul authorization_code est pris en charge.");
  if (!p.code || !p.code_verifier || !p.client_id || !p.redirect_uri) throw new ErreurOAuth("invalid_request", "Paramètres manquants.");
  const service = supabaseService();
  // Consommation atomique : un code ne sert qu'une fois
  const { data: lignes } = await service
    .from("oauth_codes")
    .update({ utilise: true })
    .eq("hash", hacher(p.code))
    .eq("utilise", false)
    .gt("expire_le", new Date().toISOString())
    .select("client_id, profil_id, redirect_uri, code_challenge");
  const c = lignes?.[0];
  if (!c || c.client_id !== p.client_id || c.redirect_uri !== p.redirect_uri) throw new ErreurOAuth("invalid_grant", "Code invalide, expiré ou déjà utilisé.");
  if (challengeDe(p.code_verifier) !== c.code_challenge) throw new ErreurOAuth("invalid_grant", "Vérification PKCE échouée.");
  const { data: client } = await service.from("oauth_clients").select("nom").eq("client_id", c.client_id).maybeSingle();
  const { clair, hash, prefixe } = genererJeton();
  const { error } = await service.from("api_tokens").insert({
    profil_id: c.profil_id, hash, prefixe,
    libelle: `Connecteur ${(client?.nom as string) || "Claude"} (OAuth)`.slice(0, 80),
    expire_le: new Date(Date.now() + JOURS_JETON_OAUTH * 86_400_000).toISOString(),
  });
  if (error) throw new Error(error.message);
  return { access_token: clair, token_type: "Bearer", expires_in: JOURS_JETON_OAUTH * 86_400, scope: "mcp" };
}
