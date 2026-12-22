import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

// Aperçu protégé et assistant des apprenants par jeton (sans compte), fichiers du lecteur (sans aucune donnée)
const PUBLIQUES = ["/connexion", "/auth/", "/apercu-elearning/", "/elearning-lecteur/", "/assistant-cours/", "/api/assistant-apprenant/"];

// Rafraîchit la session Supabase à chaque requête et redirige les visiteurs non connectés.
// Contrôle « optimiste » : l'autorisation réelle est faite par la RLS et par lib/auth.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (aEcrire) => {
        aEcrire.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        aEcrire.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const chemin = request.nextUrl.pathname;
  if (!data?.claims && !PUBLIQUES.some((p) => chemin.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = "";
    // Autorisation de Claude (OAuth) : on y revient après la connexion
    if (chemin === "/oauth/autoriser") url.searchParams.set("suivant", `${chemin}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|logo-esme-exed.png|api/mcp|api/cron|api/oauth|\\.well-known).*)"],
};
