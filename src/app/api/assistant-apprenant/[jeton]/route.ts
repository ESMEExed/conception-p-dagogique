import type { NextRequest } from "next/server";
import { supabaseService } from "@/lib/supabase/server";
import { modeles } from "@/lib/programmes";
import { iaConfiguree } from "@/lib/ia/client";
import { nettoyerConversation } from "@/lib/ia/assistant";
import { empreinteJeton, jetonBienForme } from "@/lib/elearning/apercu";
import { LIMITES_APPRENANT, lienAssistantValable } from "@/lib/assistant-apprenant/regles";
import { repondreApprenant } from "@/lib/assistant-apprenant/ia";

export const maxDuration = 120;

const refus = (erreur: string, status: number) => Response.json({ erreur }, { status, headers: { "cache-control": "no-store" } });

/**
 * Question d'un apprenant (sans compte) : `{ messages }`. Lien à jeton valable exigé ; chaque
 * question compte dans le quota du jour du lien. Rien n'est enregistré : ni question, ni réponse.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/api/assistant-apprenant/[jeton]">) {
  const { jeton } = await params;
  const invalide = () => refus("Ce lien a expiré, a été révoqué ou n’existe pas. Demandez un nouveau lien à l’équipe ESME.", 404);
  if (!jetonBienForme(jeton)) return invalide();
  if (!iaConfiguree()) return refus("L’assistant est momentanément indisponible.", 503);

  const corps = (await request.json().catch(() => ({}))) as { messages?: unknown };
  const conversation = nettoyerConversation(corps.messages).slice(-LIMITES_APPRENANT.messages);
  while (conversation.length && conversation[0].role !== "user") conversation.shift();
  if (!conversation.length) return refus("Message vide.", 400);
  if (conversation.at(-1)!.content.length > LIMITES_APPRENANT.caracteres) {
    return refus(`Question trop longue : ${LIMITES_APPRENANT.caracteres} caractères au plus.`, 400);
  }

  const service = supabaseService();
  const hash = empreinteJeton(jeton);
  const { data: l } = await service.from("assistants_apprenants").select("titre, corpus, expire_le, revoque").eq("jeton_hash", hash).maybeSingle();
  if (!l || !lienAssistantValable(l, Date.now())) return invalide();
  const { data: compte } = await service.rpc("consommer_question_assistant", { p_hash: hash });
  if (compte !== true) return refus("Le nombre de questions prévu pour aujourd’hui est atteint. Revenez demain.", 429);

  const { courant } = await modeles(service);
  const encodeur = new TextEncoder();
  const evenements = repondreApprenant({ titre: l.titre, corpus: l.corpus }, conversation, courant, request.signal);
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
  return new Response(flux, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
