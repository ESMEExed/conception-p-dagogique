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
import { enregistrerPartieLivrable, lireDeroule, lireRubriques, modifierDeroule, modifierRubriqueFiche, preparerRedaction } from "./redaction";
import { checkElearningQuality, createElearningFromProgramme, getElearning, updateElearningScreen } from "./elearning";
import { MODES_SOURCE } from "@/lib/livrables/modes";
import { SECTIONS } from "@/lib/fiche/schema";

export const VERSION_SERVEUR = "1.2.0";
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
        "ne jamais écrire « argent public ». Citez toujours les URL des faits de veille. " +
        "Rédaction avec l’abonnement Claude : pour rédiger un support de cours, une fiche mémo ou des exercices, appelez preparer_redaction_livrable, " +
        "rédigez chaque partie dans la conversation en suivant les règles et la consigne renvoyées, puis enregistrez-la avec enregistrer_partie_livrable ; " +
        "Forge fabrique ensuite les fichiers au graphisme ESME. Pour la fiche : lire_rubriques_fiche puis modifier_rubrique_fiche ; pour le déroulé : lire_deroule puis modifier_deroule. " +
        "E-learning (si le module est ouvert à ce compte) : create_elearning_from_programme crée la déclinaison e-learning d’une formation qui a un vrai déroulé ; " +
        "get_elearning lit un module (ajoutez module ou ecran pour le contenu complet) ; update_elearning_screen corrige un écran ; check_elearning_quality liste les points bloquants. " +
        "La rédaction IA, la validation et l’export SCORM se font dans Forge. " +
        "Montrez à l’utilisateur ce que vous allez enregistrer quand il le demande.",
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

  const TYPES_LIVRABLE = ["support", "memo", "exercices"] as const;

  serveur.registerTool(
    "preparer_redaction_livrable",
    {
      title: "Préparer la rédaction d’un livrable (abonnement Claude)",
      description:
        "Prépare la rédaction, dans cette conversation, du support de cours (présentation, un appel par module), de la fiche mémo ou des exercices d’une formation. " +
        "Renvoie les règles ESME, le contexte (fiche, plan, cours du formateur éventuel), la consigne de chaque partie, le nombre de diapositives ou d’exercices attendu et le format JSON d’une partie. " +
        "Une rédaction déjà commencée depuis claude.ai est reprise là où elle s’était arrêtée (sauf recommencer = true). " +
        "Avec fichier_id (un cours ou des notes déposés dans l’onglet Support de cours), mode : reprise (mettre au format ESME), etoffer (format ESME et étoffer) ou notes (vrai support à partir de notes). Réservé aux administrateurs et concepteurs.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
        type: z.enum(TYPES_LIVRABLE).describe("support (présentation PowerPoint), memo (fiche mémo) ou exercices"),
        fichier_id: z.string().uuid().optional().describe("Cours ou notes déposés à utiliser comme base"),
        mode: z.enum(MODES_SOURCE).optional(),
        recommencer: z.boolean().optional().describe("true pour repartir de zéro"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => preparerRedaction(supabase, identite, args)),
  );

  serveur.registerTool(
    "enregistrer_partie_livrable",
    {
      title: "Enregistrer une partie rédigée",
      description:
        "Enregistre dans Forge une partie rédigée dans cette conversation (un module du support ou des exercices, ou la fiche mémo), au format JSON renvoyé par preparer_redaction_livrable. " +
        "Les parties s’enregistrent dans l’ordre (index 0, 1, 2…) ; une partie déjà enregistrée peut être remplacée. À la dernière, le livrable est prêt et ses fichiers ESME téléchargeables.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
        type: z.enum(TYPES_LIVRABLE),
        index: z.number().int().min(0).describe("Numéro de la partie, à partir de 0"),
        partie: z.record(z.string(), z.unknown()).describe("La partie rédigée, au format_partie"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => enregistrerPartieLivrable(supabase, identite, args)),
  );

  serveur.registerTool(
    "lire_deroule",
    {
      title: "Lire le déroulé pédagogique",
      description: "Renvoie le déroulé pédagogique de référence d’une formation (blocs, séquences, horaires, objectifs, méthodes, contenus, évaluation) et son format JSON.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => lireDeroule(supabase, args)),
  );

  serveur.registerTool(
    "modifier_deroule",
    {
      title: "Enregistrer un déroulé retravaillé",
      description:
        "Remplace le déroulé pédagogique d’une formation par la version complète fournie (même format que lire_deroule). Il devient le déroulé « Modifié par l’équipe » : " +
        "exports Excel et PDF, support et exercices le suivent. L’équipe peut revenir au déroulé automatique dans Forge.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
        deroule: z.record(z.string(), z.unknown()).describe("Déroulé complet : objectif_strategique et blocs"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => modifierDeroule(supabase, identite, args)),
  );

  serveur.registerTool(
    "lire_rubriques_fiche",
    {
      title: "Lire les rubriques de la fiche",
      description: "Renvoie chaque rubrique de la fiche programme en texte, avec son format d’écriture, tel que modifier_rubrique_fiche l’attend.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => lireRubriques(supabase, args)),
  );

  serveur.registerTool(
    "modifier_rubrique_fiche",
    {
      title: "Réécrire une rubrique de la fiche",
      description:
        "Remplace une rubrique de la fiche programme par le texte fourni (au format renvoyé par lire_rubriques_fiche), avec contrôle des règles ESME et nouvelle version (restaurable). " +
        "Possible tant que la fiche est modifiable par ce compte.",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 300 »"),
        rubrique: z.enum(SECTIONS).describe("Rubrique à remplacer"),
        texte: z.string().min(1).max(20000),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => modifierRubriqueFiche(supabase, args)),
  );

  serveur.registerTool(
    "create_elearning_from_programme",
    {
      title: "Créer l’e-learning d’une formation",
      description:
        "Crée la déclinaison e-learning d’une formation à partir de son déroulé pédagogique (modifié par l’équipe ou issu de la conception guidée ; le déroulé de départ ne suffit pas). " +
        "Intitulé, objectifs et déroulé sont copiés tels quels : la formation n’est pas modifiée. Renvoie l’identifiant et le lien du module, à l’étape « Cadrage ».",
      inputSchema: {
        id: z.string().uuid().optional().describe("Identifiant du programme"),
        ref: z.string().max(20).optional().describe("Référence catalogue, ex. « IA 200 »"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    (args) => executer(() => createElearningFromProgramme(supabase, identite, args)),
  );

  serveur.registerTool(
    "get_elearning",
    {
      title: "Lire un module e-learning",
      description:
        "Renvoie un module e-learning : cadrage, étape, validations, scénario (fil rouge, modules, évaluation, ancrage), durée calculée et la liste des écrans (identifiant M1-E1, titre, activité, évaluation, durée). " +
        "Avec « module » (numéro) ou « ecran » (M3-E2 ou identifiant), renvoie aussi le contenu complet de ces écrans et leur activité jouable, au format attendu par update_elearning_screen.",
      inputSchema: {
        id: z.string().uuid().describe("Identifiant du module e-learning"),
        module: z.number().int().min(1).max(50).optional().describe("Numéro de module : ses écrans en entier"),
        ecran: z.string().max(40).optional().describe("Un écran : identifiant M3-E2 ou id"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => getElearning(supabase, identite, args)),
  );

  serveur.registerTool(
    "update_elearning_screen",
    {
      title: "Corriger un écran e-learning",
      description:
        "Corrige un écran d’un module e-learning. « contenu » : champs du storyboard à remplacer (titre, intention, contenu, reponses, evaluation, type_activite, mouvement, objectif, sequence, medias, duree_media_min, branchements, sources), fusionnés avec l’existant ; " +
        "une fois le storyboard validé, seuls titre, evaluation et contenu restent modifiables. « activite » : l’activité jouable complète (même format que get_elearning), une fois le storyboard validé. " +
        "L’écran passe « corrigé à la main » (l’IA ne le remplacera plus) ; la validation du contrôle qualité est retirée.",
      inputSchema: {
        id: z.string().uuid().describe("Identifiant du module e-learning"),
        ecran: z.string().min(1).max(40).describe("Écran : identifiant M3-E2 ou id"),
        contenu: z.record(z.string(), z.unknown()).optional().describe("Champs du storyboard à remplacer"),
        activite: z.record(z.string(), z.unknown()).optional().describe("Activité jouable complète, avec son champ « genre »"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (args) => executer(() => updateElearningScreen(supabase, identite, args)),
  );

  serveur.registerTool(
    "check_elearning_quality",
    {
      title: "Contrôler la qualité d’un module e-learning",
      description:
        "Lance les contrôles automatiques d’un module e-learning (couverture des objectifs, évaluation, durées, activités, accessibilité, SCORM, points à vérifier) et renvoie les points bloquants et à savoir, par rubrique, avec l’écran concerné. " +
        "Ne valide rien : la validation et l’export se font dans Forge.",
      inputSchema: { id: z.string().uuid().describe("Identifiant du module e-learning") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (args) => executer(() => checkElearningQuality(supabase, identite, args)),
  );

  return serveur;
}
