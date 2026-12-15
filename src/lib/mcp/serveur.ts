import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod/v4";
import { DISPOSITIFS, ENJEUX, SECTEURS } from "@/lib/idees/referentiel";
import { CIBLES } from "@/lib/import/tableau";
import { LISTE_FLUX } from "@/lib/veille/regles";
import type { Identite } from "./jetons";
import { addIdee, createProgrammeFromTable, ErreurOutil, getProgramme, listProgrammes, searchVeille } from "./outils";

export const VERSION_SERVEUR = "1.0.0";
const STATUTS = ["brouillon", "revue_formateur", "valide_pedagogie", "publie"] as const;
const CODES_DISPOSITIFS = DISPOSITIFS.map(([c]) => c) as [string, ...string[]];

/** Exécute un outil : résultat JSON, ou erreur lisible (sans détail interne pour les erreurs inattendues). */
async function executer(f: () => Promise<unknown>): Promise<CallToolResult> {
  try {
    const r = await f();
    return { content: [{ type: "text", text: JSON.stringify(r, null, 2) }], structuredContent: r as Record<string, unknown> };
  } catch (e) {
    const message = e instanceof ErreurOutil ? e.message : "Erreur interne d’ESME Forge : réessayez ou utilisez l’application web.";
    if (!(e instanceof ErreurOutil)) console.error("[mcp]", e);
    return { isError: true, content: [{ type: "text", text: message }] };
  }
}

/**
 * Serveur MCP d'ESME Forge pour un utilisateur : chaque appel passe par son client
 * Supabase (RLS de son rôle). Un serveur est créé par requête (mode sans état).
 */
export function creerServeurMcp(supabase: SupabaseClient, identite: Identite): McpServer {
  const serveur = new McpServer(
    { name: "esme-forge", title: "ESME Forge", version: VERSION_SERVEUR },
    {
      instructions:
        "ESME Forge est l’outil de conception de l’offre de formation continue d’ESME Executive Education. " +
        "Les programmes suivent le format du catalogue (référence, objectifs, programme, Les +). " +
        `Vous agissez avec le rôle « ${identite.role} » de ${identite.nom || identite.email} : les droits sont ceux de ce compte. ` +
        "Règles : thématiques exclues (bureautique, RH, coaching / supervision d’équipes, santé avancée, restauration, négociateur technico-commercial) ; " +
        "pas de plateau technique hors fabrication additive (sinon « via partenaire / site employeur ») ; catalogue socle ou niche obligatoire ; " +
        "ne jamais écrire « argent public ». Citez toujours les URL des faits de veille.",
    },
  );

  serveur.registerTool(
    "list_programmes",
    {
      title: "Lister les programmes",
      description: "Liste les programmes de formation d’ESME Forge accessibles avec ce compte (catalogue importé et fiches en conception), du plus récent au plus ancien.",
      inputSchema: {
        statut: z.enum(STATUTS).optional().describe("brouillon, revue_formateur, valide_pedagogie ou publie"),
        thematique: z.string().max(10).optional().describe("Code de thématique, ex. IA, CYB, ENRJ, PROJ"),
        recherche: z.string().max(100).optional().describe("Texte cherché dans le titre ou la référence"),
        limite: z.number().int().min(1).max(200).optional().describe("Nombre maximal de résultats (50 par défaut)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => listProgrammes(supabase, args)),
  );

  serveur.registerTool(
    "get_programme",
    {
      title: "Lire une fiche programme",
      description: "Renvoie la fiche complète d’un programme (titre, public, objectifs, prérequis, méthodes, programme détaillé, Les +, durée, dispositifs), par identifiant ou par référence catalogue (ex. « IA 300 »).",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme (renvoyé par list_programmes)"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => getProgramme(supabase, args)),
  );

  serveur.registerTool(
    "create_programme_from_table",
    {
      title: "Créer des programmes depuis un tableau",
      description:
        "Crée des programmes en brouillon à partir d’un tableau (une ligne par formation), avec la même conversion que l’import de fichiers : " +
        "les colonnes sont reliées automatiquement aux champs ESME Forge, rien n’est inventé (ce qui manque est signalé), les doublons sont écartés. " +
        "Appelez d’abord sans « creer » pour obtenir l’aperçu, puis avec creer = true. Réservé aux administrateurs et concepteurs. " +
        `Champs possibles pour « correspondances » : ${Object.entries(CIBLES).map(([k, v]) => `${k} (${v})`).join(", ")}.`,
      inputSchema: {
        colonnes: z.array(z.string().min(1).max(120)).min(1).max(40).describe("Intitulés des colonnes"),
        lignes: z.array(z.array(z.string().max(20000)).max(40)).min(1).max(200).describe("Lignes de données, dans l’ordre des colonnes"),
        correspondances: z.record(z.string(), z.string()).optional().describe("Colonne → champ, pour corriger la correspondance proposée ; \"\" pour ignorer une colonne"),
        defauts: z
          .object({
            thematique: z.string().max(10).optional().describe("Code de thématique appliqué si la ligne n’en a pas"),
            catalogue: z.enum(["socle", "niche"]).optional(),
            modalite: z.string().max(80).optional(),
          })
          .optional(),
        creer: z.boolean().optional().describe("true pour créer les brouillons ; sinon aperçu seulement"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => createProgrammeFromTable(supabase, identite, args)),
  );

  serveur.registerTool(
    "add_idee",
    {
      title: "Ajouter une idée de formation",
      description:
        "Ajoute une idée de formation au portefeuille d’idées (statut « proposée »), avec les règles ESME : une thématique exclue est enregistrée rejetée avec son motif, " +
        "un besoin de plateau technique lève une alerte. Les notes facultatives sont données sur 10 par critère et converties selon la pondération en vigueur ; la note /100 est calculée par ESME Forge. " +
        "Critères : alignement, demande, urgence, differenciation, faisabilite, financabilite. Réservé aux administrateurs et concepteurs.",
      inputSchema: {
        titre: z.string().min(5).max(200),
        description: z.string().max(2000).optional(),
        catalogue: z.enum(["socle", "niche"]).describe("socle : besoin large et récurrent ; niche : expertise pointue"),
        enjeu: z.enum(ENJEUX),
        secteur: z.enum(SECTEURS),
        thematique: z.string().max(10).optional().describe("Code de thématique du catalogue"),
        public_cible: z.string().max(500).optional(),
        dispositifs: z.array(z.enum(CODES_DISPOSITIFS)).optional().describe("inter, intra, poei, reconversion_vae"),
        duree_indicative: z.string().max(50).optional(),
        arguments: z
          .array(z.object({ texte: z.string().min(1).max(1000), notes_veille: z.array(z.string().uuid()).max(10).optional().describe("Notes de veille (id) qui étayent l’argument") }))
          .max(5)
          .optional(),
        risques: z.array(z.string().max(500)).max(10).optional(),
        plateau_technique: z.boolean().optional().describe("true si la formation suppose des équipements / machines"),
        notes: z
          .array(z.object({ critere: z.string(), note_sur_10: z.number().min(0).max(10), justification: z.string().max(1000).optional() }))
          .max(6)
          .optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) => executer(() => addIdee(supabase, identite, args as Parameters<typeof addIdee>[2])),
  );

  serveur.registerTool(
    "search_veille",
    {
      title: "Chercher dans la veille",
      description: "Cherche dans les notes de veille sourcées (métiers et secteurs, réglementaire des secteurs, formation professionnelle, qualité Qualiopi, opportunités de formation). Chaque fait est renvoyé avec son URL : citez-la. Une note « aucune_source » ne rapporte aucun fait.",
      inputSchema: {
        recherche: z.string().max(100).optional().describe("Texte cherché dans le titre ou le résumé"),
        flux: z.enum(LISTE_FLUX as [string, ...string[]]).optional(),
        enjeu: z.enum(ENJEUX).optional(),
        secteur: z.enum(SECTEURS).optional(),
        dispositif: z.enum(CODES_DISPOSITIFS).optional(),
        depuis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Notes depuis cette date (AAAA-MM-JJ)"),
        limite: z.number().int().min(1).max(50).optional().describe("10 par défaut"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => searchVeille(supabase, args)),
  );

  return serveur;
}
