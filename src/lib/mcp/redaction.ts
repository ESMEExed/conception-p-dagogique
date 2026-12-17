import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as z from "zod/v4";
import { SITE_URL } from "@/lib/env";
import { estEquipe } from "@/lib/roles";
import { chargerDeroule, LIBELLES_ORIGINE } from "@/lib/deroule/deroule";
import { DerouleSchema } from "@/lib/pipeline/schemas";
import { chargerLivrables, ouvrirLivrables, REDACTION_CLAUDE_AI } from "@/lib/livrables/livrables";
import { messagePartie, REGLES_LIVRABLES } from "@/lib/livrables/prompts";
import { SCHEMAS_PARTIE, type Partie, type TypeLivrable } from "@/lib/livrables/schemas";
import { MODES_SOURCE, type ModeSource } from "@/lib/livrables/modes";
import { supportDuFormateur } from "@/lib/livrables/source-depot";
import { enregistrerSection, estSection } from "@/lib/edition";
import { AIDES_SECTIONS, depuisTexte, ErreurSection, LIBELLES_SECTIONS, versTexte } from "@/lib/fiche/texte";
import { chargerFiche } from "@/lib/programmes";
import { SECTIONS } from "@/lib/fiche/schema";
import type { Identite } from "./jetons";
import { ErreurOutil, getProgramme } from "./outils";

/**
 * Rédaction depuis claude.ai, avec l'abonnement Claude de l'utilisateur : Claude lit ici le
 * plan et les consignes ESME, rédige dans la conversation, puis renvoie chaque partie à Forge,
 * qui la valide et fabrique les fichiers (PowerPoint, Word, PDF) au graphisme ESME.
 * Les livrables ainsi ouverts portent un marqueur : la page ne les reprend jamais avec la clé API.
 */

const lien = (chemin: string) => `${SITE_URL.replace(/\/$/, "")}${chemin}`;
const ONGLET: Record<TypeLivrable, string> = { support: "support", memo: "support", exercices: "exercices" };

async function journaliser(supabase: SupabaseClient, action: string, id: string, details: Record<string, unknown> = {}) {
  await supabase.rpc("journaliser", { p_action: action, p_objet_type: "programme", p_objet_id: id, p_details: { via: "mcp", ...details } });
}

function exigerEquipe(id: Identite) {
  if (!estEquipe(id.role)) throw new ErreurOutil("Cet outil est réservé aux administrateurs et aux concepteurs.");
}

/** Identifiant d'un programme à partir de son id ou de sa référence (droits du compte). */
async function idProgramme(supabase: SupabaseClient, cle: { id?: string; ref?: string }): Promise<string> {
  return (await getProgramme(supabase, cle)).id;
}

/** Format JSON attendu pour une partie (schéma de validation de Forge). */
export function formatPartie(type: TypeLivrable) {
  return z.toJSONSchema(SCHEMAS_PARTIE[type]);
}

export type DemandeRedaction = {
  id?: string; ref?: string; type: TypeLivrable;
  fichier_id?: string; mode?: ModeSource; recommencer?: boolean;
};

/**
 * Prépare (ou reprend) la rédaction d'un livrable depuis claude.ai : renvoie les règles ESME,
 * le contexte (fiche, plan, cours du formateur éventuel), la consigne de chaque partie et le
 * format JSON à respecter.
 */
export async function preparerRedaction(supabase: SupabaseClient, identite: Identite, d: DemandeRedaction) {
  exigerEquipe(identite);
  const id = await idProgramme(supabase, d);
  const existants = await chargerLivrables(supabase, id);
  let l = existants[d.type];
  const reprise = l && l.statut === "en_redaction" && l.modele === REDACTION_CLAUDE_AI && !d.recommencer;
  if (!reprise) {
    let source = null;
    if (d.fichier_id) {
      if (d.type === "exercices" && d.mode) throw new ErreurOutil("Le traitement d’un cours déposé s’applique au support de cours et à la fiche mémo.");
      const mode = d.mode ?? "reprise";
      if (!MODES_SOURCE.includes(mode)) throw new ErreurOutil(`Mode inconnu : ${MODES_SOURCE.join(", ")}.`);
      const s = await supportDuFormateur(supabase, id, { fichierId: d.fichier_id, mode });
      if ("erreur" in s) throw new ErreurOutil(s.erreur);
      source = s;
    }
    try {
      await ouvrirLivrables(supabase, id, [d.type], identite.profilId, source, REDACTION_CLAUDE_AI);
    } catch (e) {
      throw new ErreurOutil(e instanceof Error ? e.message : "Ouverture de la rédaction impossible.");
    }
    l = (await chargerLivrables(supabase, id))[d.type];
    await journaliser(supabase, "redaction_claude_ai_ouverte", id, { type: d.type, mode: source?.mode ?? null });
  }
  if (!l) throw new ErreurOutil("Rédaction introuvable.");
  const ref = await chargerDeroule(supabase, id);
  if (!ref) throw new ErreurOutil("Cette formation n’a pas encore de fiche programme.");
  const messages = l.plan.map((_, index) => messagePartie({ fiche: ref.fiche, reference: ref.reference, plan: l!.plan, index, type: d.type, source: l!.source }));
  return {
    programme_id: id,
    type: d.type,
    deja_redigees: l.parties.length,
    a_rediger: l.plan.length,
    mode_emploi:
      "Rédigez les parties dans l’ordre, en respectant les règles ESME et la consigne de chaque partie. " +
      "Après chaque partie, appelez enregistrer_partie_livrable avec l’objet JSON de la partie (format ci-dessous). " +
      "Forge fabrique le PowerPoint, le Word et le PDF au graphisme ESME quand toutes les parties sont enregistrées.",
    regles_esme: REGLES_LIVRABLES,
    contexte: messages[0]?.[0].text ?? "",
    parties: l.plan.map((p, index) => ({
      index,
      titre: p.titre,
      duree_heures: p.duree_heures,
      redigee: index < l!.parties.length,
      consigne: messages[index][1].text,
    })),
    format_partie: formatPartie(d.type),
    lien: lien(`/programmes/${id}/${ONGLET[d.type]}`),
  };
}

/** Enregistre une partie rédigée dans claude.ai, après validation ; le livrable est prêt à la dernière. */
export async function enregistrerPartieLivrable(
  supabase: SupabaseClient, identite: Identite,
  d: { id?: string; ref?: string; type: TypeLivrable; index: number; partie: unknown },
) {
  exigerEquipe(identite);
  const id = await idProgramme(supabase, d);
  const l = (await chargerLivrables(supabase, id))[d.type];
  if (!l || l.statut !== "en_redaction" || l.modele !== REDACTION_CLAUDE_AI) {
    throw new ErreurOutil("Aucune rédaction depuis claude.ai en cours pour ce livrable : appelez d’abord preparer_redaction_livrable.");
  }
  if (!Number.isInteger(d.index) || d.index < 0 || d.index > l.parties.length || d.index >= l.plan.length) {
    throw new ErreurOutil(`Partie attendue : n° ${l.parties.length} (de 0 à ${l.plan.length - 1}), dans l’ordre.`);
  }
  const v = SCHEMAS_PARTIE[d.type].safeParse(d.partie);
  if (!v.success) {
    const detail = v.error.issues.slice(0, 8).map((i) => `${i.path.join(".") || "partie"} : ${i.message}`).join(" ; ");
    throw new ErreurOutil(`La partie ne respecte pas le format attendu : ${detail}`);
  }
  const parties: Partie[] = [...l.parties];
  parties[d.index] = v.data as Partie;
  const fini = parties.length >= l.plan.length;
  const { error } = await supabase
    .from("programme_livrables")
    .update({ parties, statut: fini ? "pret" : "en_redaction", erreur: null })
    .eq("id", l.id);
  if (error) throw new ErreurOutil(`Enregistrement impossible : ${error.message}`);
  if (fini) await journaliser(supabase, "redaction_claude_ai_terminee", id, { type: d.type });
  return {
    enregistree: d.index,
    redigees: parties.length,
    total: l.plan.length,
    pret: fini,
    suite: fini ? "Livrable prêt : les fichiers au graphisme ESME sont téléchargeables dans Forge." : `Rédigez maintenant la partie n° ${parties.length}.`,
    lien: lien(`/programmes/${id}/${ONGLET[d.type]}`),
  };
}

/** Déroulé pédagogique de référence (celui que suivent les exports et les livrables). */
export async function lireDeroule(supabase: SupabaseClient, cle: { id?: string; ref?: string }) {
  const id = await idProgramme(supabase, cle);
  const d = await chargerDeroule(supabase, id);
  if (!d) throw new ErreurOutil("Cette formation n’a pas encore de fiche programme.");
  return {
    programme_id: id,
    origine: LIBELLES_ORIGINE[d.origine],
    deroule: d.deroule,
    format_deroule: z.toJSONSchema(DerouleSchema),
    lien: lien(`/programmes/${id}/deroule`),
  };
}

/** Remplace le déroulé par une version rédigée dans claude.ai (validée), comme une modification de l'équipe. */
export async function modifierDeroule(supabase: SupabaseClient, identite: Identite, d: { id?: string; ref?: string; deroule: unknown }) {
  const id = await idProgramme(supabase, d);
  const v = DerouleSchema.safeParse(d.deroule);
  if (!v.success) {
    const detail = v.error.issues.slice(0, 8).map((i) => `${i.path.join(".") || "deroule"} : ${i.message}`).join(" ; ");
    throw new ErreurOutil(`Le déroulé ne respecte pas le format attendu : ${detail}`);
  }
  if (!v.data.blocs.length || v.data.blocs.some((b) => !b.lignes.length)) throw new ErreurOutil("Chaque bloc du déroulé garde au moins une séquence.");
  const { error } = await supabase
    .from("programme_deroules")
    .upsert({ programme_id: id, deroule: v.data, maj_par: identite.profilId }, { onConflict: "programme_id" });
  if (error) throw new ErreurOutil("Vous ne pouvez pas modifier le déroulé de cette formation.");
  await journaliser(supabase, "deroule_modifie_claude_ai", id);
  return { enregistre: true, lien: lien(`/programmes/${id}/deroule`) };
}

/** Remplace une rubrique de la fiche (texte au format de l'éditeur), avec une nouvelle version. */
export async function modifierRubriqueFiche(supabase: SupabaseClient, d: { id?: string; ref?: string; rubrique: string; texte: string }) {
  const id = await idProgramme(supabase, d);
  if (!estSection(d.rubrique)) throw new ErreurOutil(`Rubrique inconnue. Rubriques : ${SECTIONS.join(", ")}.`);
  let valeur: unknown;
  try {
    valeur = depuisTexte(d.rubrique, d.texte);
  } catch (e) {
    throw new ErreurOutil(e instanceof ErreurSection ? e.message : "Texte illisible pour cette rubrique.");
  }
  const r = await enregistrerSection(supabase, id, d.rubrique, valeur, `Rubrique « ${LIBELLES_SECTIONS[d.rubrique]} » rédigée depuis claude.ai`);
  if (r.erreur) throw new ErreurOutil(r.erreur);
  return { rubrique: d.rubrique, version: r.version, lien: lien(`/programmes/${id}`) };
}

/** Rubriques de la fiche en texte, au format attendu par modifier_rubrique_fiche. */
export async function lireRubriques(supabase: SupabaseClient, cle: { id?: string; ref?: string }) {
  const id = await idProgramme(supabase, cle);
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) throw new ErreurOutil("Cette formation n’a pas encore de fiche programme.");
  return {
    programme_id: id,
    titre: p.fiche.titre,
    rubriques: SECTIONS.map((t) => ({
      rubrique: t,
      libelle: LIBELLES_SECTIONS[t],
      format: AIDES_SECTIONS[t] ?? "Texte libre.",
      texte: versTexte(t, p.fiche![t as keyof typeof p.fiche]),
    })),
    lien: lien(`/programmes/${id}`),
  };
}
