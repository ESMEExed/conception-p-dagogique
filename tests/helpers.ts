import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

// Charge .env.local (instance Supabase locale) pour les tests d'intégration
for (const ligne of readFileSync(".env.local", "utf8").split("\n")) {
  const m = ligne.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}

export const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
export const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
export const MDP = "forge-demo-2027";

export const service = createClient(URL, SERVICE, { auth: { persistSession: false } });

export async function connecter(email: string): Promise<SupabaseClient> {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: MDP });
  if (error) throw new Error(`Connexion ${email} : ${error.message}`);
  return c;
}

export const anonyme = () => createClient(URL, ANON, { auth: { persistSession: false } });
