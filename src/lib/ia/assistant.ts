import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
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

/** Dossier de la base de connaissances : chaque fichier .md est donné à l'assistant, dans l'ordre des noms. */
export const DOSSIER_CONNAISSANCES = path.join(process.cwd(), "sources", "connaissances");

type DocumentConnaissance = { nom: string; texte: string; visible: Role[] | null };

/** En-tête facultatif d'un document : « visible: admin, concepteur » limite les rôles qui le reçoivent. */
export function lireDocument(nom: string, brut: string): DocumentConnaissance {
  const entete = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(brut);
  const ligne = entete && /^visible:\s*(.*)$/m.exec(entete[1]);
  const visible = ligne ? (ligne[1].split(",").map((r) => r.trim()).filter(Boolean) as Role[]) : null;
  return { nom, texte: (entete ? brut.slice(entete[0].length) : brut).trim(), visible };
}

let documents: Promise<DocumentConnaissance[]> | null = null;
async function lireDossier(dossier: string): Promise<DocumentConnaissance[]> {
  const fichiers = (await readdir(dossier)).filter((f) => f.endsWith(".md")).sort();
  return Promise.all(fichiers.map(async (f) => lireDocument(f, await readFile(path.join(dossier, f), "utf8"))));
}

/**
 * Base de connaissances (guide de la plateforme, process ESME) pour un rôle : les documents
 * réservés à d'autres rôles sont écartés. Le dossier est lu une fois par instance du serveur.
 */
export async function baseConnaissances(role: Role, dossier = DOSSIER_CONNAISSANCES): Promise<string> {
  let docs: DocumentConnaissance[];
  if (dossier !== DOSSIER_CONNAISSANCES) docs = await lireDossier(dossier);
  else {
    documents ??= lireDossier(dossier).catch((e) => {
      documents = null;
      throw e;
    });
    docs = await documents;
  }
  return docs
    .filter((d) => !d.visible || d.visible.includes(role))
    .map((d) => `<document nom="${d.nom}">\n${d.texte}\n</document>`)
    .join("\n\n");
}

const CONSIGNES = `Tu es l’assistant d’ESME Forge, la plateforme de conception pédagogique d’ESME Executive Education (formation continue des ingénieurs et cadres de l’industrie et de l’énergie).

Ta mission : aider chaque utilisateur à **appliquer les process d’ESME** et à **naviguer et utiliser la plateforme** : où aller, quel bouton utiliser, dans quel ordre, qui peut le faire, quelle règle s’applique. Tu aides aussi à trouver et comprendre les formations, idées et notes de veille, et à concevoir (objectifs, séquençage, méthodes, évaluation).

Règles :
- Appuie-toi d’abord sur la base de connaissances ci-dessous. Pour un process ESME, réponds uniquement à partir de cette base ; si elle ne couvre pas la question, dis-le clairement et propose de s’adresser à l’administration de la plateforme. N’invente jamais une étape, un délai, un interlocuteur ou une règle.
- Pour une question « comment faire », donne les étapes numérotées, avec le nom exact des pages et des boutons et un lien vers la page sous la forme [Nom de la page](/chemin) (chemins relatifs). Pour une page propre à une formation (/programmes/[id]/…), cherche d’abord la formation avec les outils pour donner le bon lien.
- Tiens compte du rôle de la personne : si elle n’a pas le droit de faire quelque chose, dis-le et indique qui peut le faire. Ne propose que des pages auxquelles elle a accès.
- Tiens compte de la page affichée : « ici », « cette page », « cette formation » désignent cette page.
- Pour toute question sur le contenu de Forge (formations, idées, veille), appelle les outils au lieu de deviner. N’invente jamais une formation, une référence, un chiffre ni une source.
- Tu ne modifies rien toi-même : tu expliques comment faire dans la plateforme.
- Réponds en français, de façon concise et concrète. Markdown simple seulement : paragraphes, listes, **gras**, liens.`;

async function blocsSysteme(nom: string, role: Role, page: string) {
  const pages = NAVIGATION.filter((n) => n.roles.includes(role)).map((n) => `- ${n.libelle} : ${n.href}`).join("\n");
  return [
    { type: "text" as const, text: CONSIGNES },
    // Préfixe stable (consignes + base) mis en cache ; seul le contexte de la personne change
    { type: "text" as const, text: `<base_de_connaissances>\n${await baseConnaissances(role)}\n</base_de_connaissances>`, cache_control: { type: "ephemeral" as const } },
    {
      type: "text" as const,
      text: `Personne connectée : ${nom || "membre de l’équipe"} (${LIBELLES_ROLES[role]}). Page affichée : ${page || "/"}.\nPages du menu accessibles à ce rôle :\n${pages}`,
    },
  ];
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
        system: await blocsSysteme(profil.nom, profil.role, page),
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
