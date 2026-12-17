import type { NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { modeles } from "@/lib/programmes";
import { iaConfiguree } from "@/lib/ia/client";
import { nettoyerConversation, repondre } from "@/lib/ia/assistant";

export const maxDuration = 300;

/**
 * Assistant conversationnel : reçoit `{ messages, page }` et renvoie la réponse au fil de
 * l'eau, une ligne JSON par événement (texte, outil en cours, erreur, fin).
 */
export async function POST(request: NextRequest) {
  const profil = await profilCourant();
  if (!profil || profil.mdpProvisoire) return new Response("Non connecté", { status: 401 });
  if (!iaConfiguree()) return Response.json({ erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur." }, { status: 503 });

  const corps = (await request.json().catch(() => ({}))) as { messages?: unknown; page?: unknown };
  const conversation = nettoyerConversation(corps.messages);
  if (!conversation.length) return Response.json({ erreur: "Message vide." }, { status: 400 });
  const page = typeof corps.page === "string" ? corps.page.slice(0, 200) : "/";

  const supabase = await supabaseServeur();
  const { courant } = await modeles(supabase);
  const encodeur = new TextEncoder();
  const evenements = repondre(supabase, profil, conversation, page, courant, request.signal);

  const flux = new ReadableStream<Uint8Array>({
    async pull(controleur) {
      const { value, done } = await evenements.next();
      if (done) controleur.close();
      else controleur.enqueue(encodeur.encode(JSON.stringify(value) + "\n"));
    },
    async cancel() {
      await evenements.return(undefined);
    },
  });
  return new Response(flux, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}
