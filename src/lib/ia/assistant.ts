import "server-only";
import * as z from "zod/v4";
import type { SupabaseClient } from "@supabase/supabase-js";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { BetaMessageParam } from "@anthropic-ai/sdk/resources/beta";
import { NAVIGATION, LIBELLES_ROLES, peutVoir, type Role } from "@/lib/roles";
import { chargerFiche } from "@/lib/programmes";
import { listerIdees } from "@/lib/idees/idees";
import { listProgrammes, searchVeille } from "@/lib/mcp/outils";
import { clientIA, optionsRepli, messageErreurIA } from "./client";

/** Un message de la conversation tel que l'interface l'envoie (texte seul). */
export type MessageAssistant = { role: "user" | "assistant"; content: string };

/** Événements envoyés au navigateur, une ligne JSON par événement. */
export type EvenementAssistant =
  | { t: "texte"; v: string }
  | { t: "outil"; v: string }
  | { t: "erreur"; v: string }
  | { t: "fin" };

export const LIMITES = { messages: 30, caracteres: 6000 } as const;

/** Garde les derniers échanges, bornés, en commençant par un message de la personne. */
export function nettoyerConversation(brut: unknown): MessageAssistant[] {
  if (!Array.isArray(brut)) return [];
  const messages = brut
    .filter((m): m is MessageAssistant =>
      Boolean(m) && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim() !== "")
    .map((m) => ({ role: m.role, content: m.content.slice(0, LIMITES.caracteres) }))
    .slice(-LIMITES.messages);
  while (messages.length && messages[0].role !== "user") messages.shift();
  // L'API attend une alternance : deux messages consécutifs du même rôle sont fusionnés
  const fusion: MessageAssistant[] = [];
  for (const m of messages) {
    const dernier = fusion.at(-1);
    if (dernier?.role === m.role) dernier.content += `\n\n${m.content}`;
    else fusion.push({ ...m });
  }
  return fusion.at(-1)?.role === "user" ? fusion : [];
}

const LIBELLES_OUTILS: Record<string, string> = {
  lister_formations: "Recherche dans les formations…",
  lire_formation: "Lecture de la fiche…",
  chercher_veille: "Recherche dans la veille…",
  lister_idees: "Lecture des idées…",
};

const json = (x: unknown) => JSON.stringify(x);

/** Outils en lecture seule ; la base applique les droits de la personne connectée (RLS). */
function outils(supabase: SupabaseClient, role: Role) {
  const liste = [
    betaZodTool({
      name: "lister_formations",
      description:
        "Liste les formations (programmes) visibles par la personne : réf., titre, statut, thématique, durée, lien. Filtre par texte (titre ou réf.), statut (brouillon, revue_formateur, valide, publie) ou code de thématique (IA, CYB…).",
      inputSchema: z.object({
        recherche: z.string().optional(),
        statut: z.string().optional(),
        thematique: z.string().optional(),
        limite: z.number().int().min(1).max(100).optional(),
      }),
      run: async (a) => json(await listProgrammes(supabase, { ...a, limite: a.limite ?? 30 })),
    }),
    betaZodTool({
      name: "lire_formation",
      description: "Fiche complète d'une formation (objectifs, prérequis, programme séquencé, les +…), par identifiant ou par référence catalogue (« IA 300 »).",
      inputSchema: z.object({ id: z.string().optional(), ref: z.string().optional() }),
      run: async ({ id, ref }) => {
        let cle = id?.trim();
        if (!cle && ref) {
          const r = ref.trim().toUpperCase().replace(/^([A-Z]+)\s*-?\s*(\d)/, "$1 $2");
          const { data } = await supabase.from("programmes").select("id").eq("ref", r).maybeSingle();
          if (!data) return `Aucune formation de référence « ${r} » accessible avec ce compte.`;
          cle = data.id;
        }
        if (!cle) return "Indiquez l’identifiant ou la référence de la formation.";
        const p = await chargerFiche(supabase, cle).catch(() => null);
        if (!p) return "Formation introuvable ou non accessible avec ce compte.";
        return json({ id: p.id, ref: p.ref, statut: p.statut, version: p.versionCourante, lien: `/programmes/${p.id}`, fiche: p.fiche });
      },
    }),
  ];
  if (peutVoir("/veille", role)) {
    liste.push(
      betaZodTool({
        name: "chercher_veille",
        description: "Notes de veille sourcées (résumé, faits avec URL, tags). Filtre par texte libre ; « depuis » au format AAAA-MM-JJ.",
        inputSchema: z.object({ recherche: z.string().optional(), depuis: z.string().optional(), limite: z.number().int().min(1).max(20).optional() }),
        run: async (a) => json(await searchVeille(supabase, a)),
      }),
    );
  }
  if (peutVoir("/idees", role)) {
    liste.push(
      betaZodTool({
        name: "lister_idees",
        description: "Idées de formation, triées par note de pertinence décroissante. Filtre par statut ou code de thématique.",
        inputSchema: z.object({ statut: z.string().optional(), thematique: z.string().optional(), limite: z.number().int().min(1).max(50).optional() }),
        run: async ({ limite, ...f }) => {
          const idees = await listerIdees(supabase, f);
          return json(
            idees.slice(0, limite ?? 20).map((i) => ({
              id: i.id, titre: i.titre, statut: i.statut, note_sur_100: i.score_total, thematique: i.thematique,
              enjeu: i.enjeu, secteur: i.secteur, catalogue: i.catalogue, description: i.description, lien: `/idees/${i.id}`,
            })),
          );
        },
      }),
    );
  }
  return liste;
}

function consignes(nom: string, role: Role, page: string): string {
  const pages = NAVIGATION.filter((n) => n.roles.includes(role)).map((n) => `- ${n.libelle} : ${n.href}`).join("\n");
  return `Tu es l’assistant d’ESME Forge, l’atelier de conception pédagogique d’ESME Executive Education (formation continue des ingénieurs et cadres de l’industrie et de l’énergie).

Tu aides l’équipe à : trouver et comprendre les formations, idées et notes de veille ; concevoir (objectifs opérationnels, séquençage, méthodes actives, évaluation) ; reformuler ; s’orienter dans l’application.

Règles :
- Réponds en français, de façon concise et concrète. Markdown simple seulement : paragraphes, listes à puces, **gras**, liens.
- Pour toute question sur le contenu de Forge, appelle les outils au lieu de deviner. N’invente jamais une formation, une référence, un chiffre ni une source.
- Donne les liens vers les pages de l’application sous la forme [Titre](/chemin) (chemins relatifs).
- Tu ne modifies rien : pour créer ou changer une fiche, indique la page à utiliser (éditeur, nouvelle formation, import…).
- Règles ESME à rappeler si utile : titre à l’impératif ; prérequis terminés par « Auto-positionnement individuel initial. » ; jamais « argent public » ; pas de plateau technique chez ESME hors fabrication additive (« via partenaire / site employeur »).

Personne connectée : ${nom || "membre de l’équipe"} (${LIBELLES_ROLES[role]}). Page affichée : ${page || "/"}.
Pages accessibles :
${pages}`;
}

/** Fait tourner la conversation et émet le texte au fil de l'eau. */
export async function* repondre(
  supabase: SupabaseClient,
  profil: { nom: string; role: Role },
  conversation: MessageAssistant[],
  page: string,
  modele: string,
  signal?: AbortSignal,
): AsyncGenerator<EvenementAssistant> {
  try {
    const runner = clientIA().beta.messages.toolRunner(
      {
        model: modele,
        max_tokens: 8000,
        max_iterations: 8,
        ...optionsRepli(modele),
        thinking: { type: "adaptive" },
        output_config: { effort: "low" },
        system: [{ type: "text", text: consignes(profil.nom, profil.role, page), cache_control: { type: "ephemeral" } }],
        tools: outils(supabase, profil.role),
        messages: conversation as BetaMessageParam[],
        stream: true,
      },
      { signal },
    );
    let dejaEcrit = false;
    for await (const flux of runner) {
      for await (const ev of flux) {
        if (ev.type === "content_block_start" && ev.content_block.type === "tool_use") {
          yield { t: "outil", v: LIBELLES_OUTILS[ev.content_block.name] ?? "Recherche…" };
        } else if (ev.type === "content_block_start" && ev.content_block.type === "text" && dejaEcrit) {
          yield { t: "texte", v: "\n\n" };
        } else if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
          dejaEcrit = true;
          yield { t: "texte", v: ev.delta.text };
        }
      }
      const message = await flux.finalMessage();
      if (message.stop_reason === "refusal") yield { t: "erreur", v: "Le modèle a décliné cette demande." };
      if (message.stop_reason === "max_tokens") yield { t: "erreur", v: "Réponse tronquée : demandez la suite." };
    }
    yield { t: "fin" };
  } catch (e) {
    if (signal?.aborted) return;
    yield { t: "erreur", v: messageErreurIA(e) };
  }
}
