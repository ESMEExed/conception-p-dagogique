import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";
import { supabaseService } from "@/lib/supabase/server";
import type { Role } from "@/lib/roles";

export const PREFIXE_JETON = "forge_";

/** Jeton aléatoire (256 bits). Seul son hash SHA-256 est stocké. */
export function genererJeton(): { clair: string; hash: string; prefixe: string } {
  const clair = `${PREFIXE_JETON}${randomBytes(32).toString("base64url")}`;
  return { clair, hash: hacher(clair), prefixe: clair.slice(0, PREFIXE_JETON.length + 6) };
}

export const hacher = (jeton: string) => createHash("sha256").update(jeton, "utf8").digest("hex");

/** Extrait le jeton d'un en-tête « Authorization: Bearer forge_… ». */
export function jetonDeLEnTete(enTete: string | null): string | null {
  const m = enTete?.match(/^Bearer\s+(forge_[A-Za-z0-9_-]{20,100})\s*$/);
  return m ? m[1] : null;
}

export type Jeton = { id: string; libelle: string; prefixe: string; dernier_usage: string | null; revoque: boolean; created_at: string; expire_le: string | null };

/** Crée un jeton pour l'utilisateur connecté (RLS : uniquement pour soi). Le jeton en clair n'est rendu qu'une fois. */
export async function creerJeton(supabase: SupabaseClient, libelle: string, joursValidite: number | null): Promise<string> {
  const { clair, hash, prefixe } = genererJeton();
  const expire_le = joursValidite ? new Date(Date.now() + joursValidite * 86_400_000).toISOString() : null;
  const { error } = await supabase.from("api_tokens").insert({ hash, prefixe, libelle: libelle.trim().slice(0, 80), expire_le });
  if (error) throw new Error(`Création du jeton impossible : ${error.message}`);
  return clair;
}

export async function mesJetons(supabase: SupabaseClient, profilId: string): Promise<Jeton[]> {
  const { data } = await supabase
    .from("api_tokens")
    .select("id, libelle, prefixe, dernier_usage, revoque, created_at, expire_le")
    .eq("profil_id", profilId)
    .order("created_at", { ascending: false });
  return (data ?? []) as Jeton[];
}

export async function revoquerJeton(supabase: SupabaseClient, id: string) {
  const { error, data } = await supabase.from("api_tokens").update({ revoque: true }).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Jeton introuvable.");
}

export type Identite = { jetonId: string; profilId: string; email: string; nom: string; role: Role };

/**
 * Vérifie un jeton (clé service : la table n'est pas lisible sans session). Refuse un
 * jeton inconnu, révoqué, expiré, ou dont le propriétaire est désactivé.
 */
export async function authentifier(jeton: string): Promise<Identite | null> {
  const service = supabaseService();
  const { data } = await service
    .from("api_tokens")
    .select("id, profil_id, revoque, expire_le, profils (email, nom, role, actif)")
    .eq("hash", hacher(jeton))
    .maybeSingle();
  if (!data || data.revoque) return null;
  if (data.expire_le && Date.parse(data.expire_le) < Date.now()) return null;
  const p = data.profils as unknown as { email: string; nom: string; role: Role; actif: boolean } | null;
  if (!p?.actif) return null;
  // Au plus une écriture par minute et par jeton
  await service
    .from("api_tokens")
    .update({ dernier_usage: new Date().toISOString() })
    .eq("id", data.id)
    .or(`dernier_usage.is.null,dernier_usage.lt.${new Date(Date.now() - 60_000).toISOString()}`);
  return { jetonId: data.id, profilId: data.profil_id, email: p.email, nom: p.nom, role: p.role };
}

type Session = { access: string; expire: number };
const sessions = new Map<string, Session>();

/**
 * Client Supabase agissant comme le propriétaire du jeton : toutes les requêtes des outils
 * MCP passent par la RLS de cet utilisateur. La session est ouverte côté serveur par un lien
 * de connexion à usage unique (aucun e-mail envoyé), puis gardée en mémoire jusqu'à son expiration.
 */
export async function clientUtilisateur(id: Identite): Promise<SupabaseClient> {
  let s = sessions.get(id.profilId);
  if (!s || s.expire - Date.now() < 120_000) {
    const { data: lien, error } = await supabaseService().auth.admin.generateLink({ type: "magiclink", email: id.email });
    if (error || !lien.properties?.hashed_token) throw new Error(`Ouverture de session impossible : ${error?.message ?? "lien absent"}`);
    const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error: e2 } = await anon.auth.verifyOtp({ token_hash: lien.properties.hashed_token, type: "email" });
    if (e2 || !data.session) throw new Error(`Ouverture de session impossible : ${e2?.message ?? "session absente"}`);
    if (data.session.user.id !== id.profilId) throw new Error("Session ouverte pour un autre compte.");
    s = { access: data.session.access_token, expire: (data.session.expires_at ?? 0) * 1000 };
    sessions.set(id.profilId, s);
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${s.access}` } },
  });
}
