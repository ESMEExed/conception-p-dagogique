import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServeur } from "@/lib/supabase/server";

// Point d'arrivée du lien magique (flux PKCE `code` ou `token_hash`)
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const supabase = await supabaseServeur();

  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  if (ok) await supabase.rpc("journaliser", { p_action: "connexion", p_objet_type: "session", p_objet_id: null });
  return NextResponse.redirect(new URL(ok ? "/" : "/connexion?erreur=lien", origin));
}
