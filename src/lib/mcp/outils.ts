import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/env";
import { estEquipe } from "@/lib/roles";
import { chargerFiche, creerProgramme, RefDejaPrise } from "@/lib/programmes";
import { criteres, sauverIdee, IdeeInvalide, type NoteCritere } from "@/lib/idees/idees";
import { noteSurPoids, type IdeeSaisie } from "@/lib/idees/regles";
import type { Dispositif } from "@/lib/idees/referentiel";
import { convertirLigne, type ContexteConversion } from "@/lib/import/conversion";
import { libellesThematiques } from "@/lib/import/import";
import { normaliser, suggererCorrespondances, CIBLES, type Cible, type Correspondances } from "@/lib/import/tableau";
import { listerNotes } from "@/lib/veille/veille";
import type { Identite } from "./jetons";

/** Erreur destinée à l'utilisateur de Claude (renvoyée comme résultat d'outil en erreur). */
export class ErreurOutil extends Error {}

const lien = (chemin: string) => `${SITE_URL.replace(/\/$/, "")}${chemin}`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function journaliser(supabase: SupabaseClient, action: string, type: string, id: string | null, details: Record<string, unknown> = {}) {
  await supabase.rpc("journaliser", { p_action: action, p_objet_type: type, p_objet_id: id, p_details: { via: "mcp", ...details } });
}

function exigerEquipe(id: Identite) {
  if (!estEquipe(id.role)) throw new ErreurOutil("Cet outil est réservé aux administrateurs et aux concepteurs.");
}

// ---------------------------------------------------------------------------------------------
export type FiltresProgrammes = { statut?: string; thematique?: string; recherche?: string; limite?: number };

/** Programmes visibles par l'utilisateur (RLS : un formateur ne voit que ceux qui lui sont confiés). */
export async function listProgrammes(supabase: SupabaseClient, f: FiltresProgrammes) {
  let req = supabase
    .from("programmes")
    .select("id, ref, titre, statut, thematique, duree_jours, modalite, catalogue, dispositifs, origine, updated_at")
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(f.limite ?? 50, 1), 200));
  if (f.statut) req = req.eq("statut", f.statut);
  if (f.thematique) req = req.eq("thematique", f.thematique.toUpperCase());
  if (f.recherche) {
    const t = f.recherche.replace(/[%_,()*\\"]/g, " ").trim();
    if (t) req = req.or(`titre.ilike.%${t}%,ref.ilike.%${t}%`);
  }
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return {
    nombre: data.length,
    programmes: data.map((p) => ({ ...p, duree_jours: Number(p.duree_jours), lien: lien(`/programmes/${p.id}`) })),
  };
}

// ---------------------------------------------------------------------------------------------
/** Fiche complète d'un programme, par identifiant ou par référence catalogue (« IA 300 »). */
export async function getProgramme(supabase: SupabaseClient, cle: { id?: string; ref?: string }) {
  let id = cle.id?.trim();
  if (!id && cle.ref) {
    const ref = cle.ref.trim().toUpperCase().replace(/^([A-Z]+)\s*-?\s*(\d)/, "$1 $2");
    const { data } = await supabase.from("programmes").select("id").eq("ref", ref).maybeSingle();
    if (!data) throw new ErreurOutil(`Aucun programme de référence « ${ref} » accessible avec ce compte.`);
    id = data.id;
  }
  if (!id || !UUID.test(id)) throw new ErreurOutil("Indiquez l’identifiant (id) ou la référence (ref) du programme.");
  const p = await chargerFiche(supabase, id);
  if (!p) throw new ErreurOutil("Programme introuvable ou non accessible avec ce compte.");
  await journaliser(supabase, "mcp_get_programme", "programme", id);
  return {
    id: p.id,
    ref: p.ref,
    statut: p.statut,
    sous_thematique: p.sousThematique,
    version: p.versionCourante,
    lien: lien(`/programmes/${p.id}`),
    fiche: p.fiche,
    mentions: { referente_handicap: p.mentions.referente_handicap, nda: p.mentions.nda },
  };
}

// ---------------------------------------------------------------------------------------------
export type DemandeTableau = {
  colonnes: string[];
  lignes: string[][];
  correspondances?: Record<string, string>;
  defauts?: { thematique?: string; catalogue?: "socle" | "niche"; modalite?: string };
  creer?: boolean;
};

/**
 * Crée des programmes (brouillons) à partir d'un tableau, avec la même conversion que
 * l'import de fichiers : correspondance des colonnes proposée, contenu jamais inventé,
 * doublons écartés. Sans « creer: true », renvoie seulement l'aperçu.
 */
export async function createProgrammeFromTable(supabase: SupabaseClient, id: Identite, d: DemandeTableau) {
  exigerEquipe(id);
  const colonnes = d.colonnes.map((c) => c.trim());
  if (!colonnes.length || colonnes.some((c) => !c)) throw new ErreurOutil("Chaque colonne doit avoir un intitulé.");
  if (new Set(colonnes).size !== colonnes.length) throw new ErreurOutil("Deux colonnes portent le même intitulé.");

  const proposees = suggererCorrespondances(colonnes);
  const correspondances: Correspondances = { ...proposees };
  for (const [col, cible] of Object.entries(d.correspondances ?? {})) {
    if (!colonnes.includes(col)) throw new ErreurOutil(`Correspondance pour une colonne absente : « ${col} ».`);
    if (cible && !(cible in CIBLES)) throw new ErreurOutil(`Champ inconnu « ${cible} ». Champs possibles : ${Object.keys(CIBLES).join(", ")}.`);
    correspondances[col] = cible as Cible | "";
  }
  if (!Object.values(correspondances).includes("titre")) {
    throw new ErreurOutil(`Aucune colonne n’est reliée au titre. Correspondance proposée : ${JSON.stringify(proposees)}. Précisez « correspondances ».`);
  }

  const thematiques = await libellesThematiques(supabase);
  const thematiqueDefaut = d.defauts?.thematique?.toUpperCase() ?? "";
  if (thematiqueDefaut && !thematiques.some((t) => t.code === thematiqueDefaut)) {
    throw new ErreurOutil(`Thématique inconnue « ${thematiqueDefaut} ». Codes possibles : ${thematiques.map((t) => t.code).join(", ")}.`);
  }
  const ctx: ContexteConversion = {
    thematiques,
    defauts: { thematique: thematiqueDefaut, catalogue: d.defauts?.catalogue ?? "socle", modalite: d.defauts?.modalite ?? "Présentiel ou distanciel" },
  };

  const { data: existants } = await supabase.from("programmes").select("ref, titre");
  const refs = new Set((existants ?? []).map((p) => p.ref).filter(Boolean));
  const titres = new Set((existants ?? []).map((p) => normaliser(p.titre)));
  const vus = new Set<string>();

  const lignes = [];
  for (const [i, cellules] of d.lignes.entries()) {
    const numero = i + 1;
    const valeurs = Object.fromEntries(colonnes.map((c, j) => [c, String(cellules[j] ?? "")]));
    const conversion = convertirLigne(valeurs, correspondances, ctx);
    if (conversion.statut !== "pret") {
      lignes.push({ ligne: numero, statut: conversion.statut, message: conversion.message });
      continue;
    }
    const t = normaliser(conversion.fiche.titre);
    const doublon =
      conversion.ref && refs.has(conversion.ref) ? `Réf. ${conversion.ref} déjà présente dans ESME Forge.`
      : titres.has(t) ? "Un programme portant ce titre existe déjà dans ESME Forge."
      : vus.has(t) ? "Titre en double dans le tableau."
      : null;
    vus.add(t);
    if (doublon) {
      lignes.push({ ligne: numero, statut: "ignoree", titre: conversion.fiche.titre, message: doublon });
      continue;
    }
    if (!d.creer) {
      lignes.push({ ligne: numero, statut: "pret", titre: conversion.fiche.titre, ref: conversion.ref, thematique: conversion.fiche.thematique, avertissements: conversion.avertissements });
      continue;
    }
    const fiche = {
      ...conversion.fiche,
      note_conception: [conversion.fiche.note_conception, `Créé depuis Claude (serveur MCP) par ${id.nom || "un utilisateur"}, ligne ${numero} du tableau.`].filter(Boolean).join("\n"),
    };
    try {
      const nouvelId = await creerProgramme(supabase, fiche, { auteur: id.profilId, origine: "mcp", motif: "Création depuis Claude (MCP)", ref: conversion.ref, codeBase: conversion.codeBase });
      const { data: cree } = await supabase.from("programmes").select("ref").eq("id", nouvelId).single();
      titres.add(t);
      lignes.push({ ligne: numero, statut: "cree", id: nouvelId, ref: cree?.ref ?? null, titre: fiche.titre, lien: lien(`/programmes/${nouvelId}`), avertissements: conversion.avertissements });
    } catch (e) {
      lignes.push({ ligne: numero, statut: e instanceof RefDejaPrise ? "ignoree" : "erreur", titre: fiche.titre, message: e instanceof Error ? e.message : String(e) });
    }
  }

  const bilan = {
    crees: lignes.filter((l) => l.statut === "cree").length,
    prets: lignes.filter((l) => l.statut === "pret").length,
    ignorees: lignes.filter((l) => l.statut === "ignoree").length,
    erreurs: lignes.filter((l) => l.statut === "erreur").length,
  };
  if (d.creer) await journaliser(supabase, "mcp_create_programme_from_table", "programme", null, bilan);
  return {
    mode: d.creer ? "creation" : "apercu",
    correspondances,
    bilan,
    lignes,
    ...(d.creer ? {} : { suite: "Aperçu seulement : rappelez l’outil avec creer = true pour créer les brouillons." }),
  };
}

// ---------------------------------------------------------------------------------------------
export type DemandeIdee = {
  titre: string;
  description?: string;
  catalogue: "socle" | "niche";
  enjeu: string;
  secteur: string;
  thematique?: string;
  public_cible?: string;
  dispositifs?: Dispositif[];
  duree_indicative?: string;
  arguments?: { texte: string; notes_veille?: string[] }[];
  risques?: string[];
  plateau_technique?: boolean;
  notes?: { critere: string; note_sur_10: number; justification?: string }[];
};

/**
 * Ajoute une idée (origine « mcp ») avec les mêmes règles que l'interface : thématique
 * exclue → rejetée avec son motif, alerte plateau, « argent public » refusé. Les notes
 * sur 10 sont converties sur le poids de chaque critère ; le total est calculé en base.
 */
export async function addIdee(supabase: SupabaseClient, id: Identite, d: DemandeIdee) {
  exigerEquipe(id);
  const crit = await criteres(supabase);
  for (const n of d.notes ?? []) {
    if (!crit.some((c) => c.code === n.critere)) {
      throw new ErreurOutil(`Critère inconnu « ${n.critere} ». Critères : ${crit.map((c) => `${c.code} (${c.libelle})`).join(", ")}.`);
    }
  }
  const scores: NoteCritere[] = d.notes?.length
    ? crit.map((c) => {
        const n = d.notes!.find((x) => x.critere === c.code);
        return { critere: c.code, note: n ? noteSurPoids(n.note_sur_10, c.poids) : 0, justification: n?.justification?.trim() || (n ? "" : "Non évalué.") };
      })
    : [];
  const saisie: IdeeSaisie = {
    titre: d.titre,
    description: d.description ?? "",
    catalogue: d.catalogue,
    enjeu: d.enjeu,
    secteur: d.secteur,
    thematique: d.thematique?.toUpperCase() || null,
    public_cible: d.public_cible ?? "",
    dispositifs: d.dispositifs ?? [],
    duree_indicative: d.duree_indicative ?? "",
    arguments: (d.arguments ?? []).map((a) => ({ texte: a.texte, note_ids: (a.notes_veille ?? []).filter((x) => UUID.test(x)) })),
    risques: d.risques ?? [],
    plateau: d.plateau_technique ?? false,
  };
  try {
    const r = await sauverIdee(supabase, saisie, scores, { origine: "mcp" });
    const { data } = await supabase.from("idees").select("statut, score_total, motif_rejet, alerte_plateau").eq("id", r.id).single();
    await journaliser(supabase, "mcp_add_idee", "idee", r.id);
    return {
      id: r.id,
      statut: data?.statut,
      note_sur_100: data?.score_total ?? null,
      motif_rejet: data?.motif_rejet || null,
      alerte_plateau: data?.alerte_plateau
        ? "Formation supposant un plateau technique : ESME n’en a pas hors fabrication additive, à réaliser « via partenaire / site employeur »."
        : null,
      lien: lien(`/idees/${r.id}`),
    };
  } catch (e) {
    if (e instanceof IdeeInvalide) throw new ErreurOutil(e.message);
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
export type RechercheVeille = { recherche?: string; flux?: string; enjeu?: string; secteur?: string; dispositif?: string; depuis?: string; limite?: number };

/** Notes de veille sourcées : chaque fait est rendu avec son URL. */
export async function searchVeille(supabase: SupabaseClient, r: RechercheVeille) {
  const notes = await listerNotes(supabase, {
    texte: r.recherche, flux: r.flux, enjeu: r.enjeu, secteur: r.secteur, dispositif: r.dispositif, depuis: r.depuis,
    limite: Math.min(Math.max(r.limite ?? 10, 1), 50),
  });
  return {
    nombre: notes.length,
    notes: notes.map((n) => ({
      id: n.id,
      flux: n.flux,
      titre: n.titre,
      date_veille: n.date_veille.slice(0, 10),
      date_publication: n.date_publication,
      resume: n.resume,
      aucune_source: n.aucune_source,
      thematique: n.thematique,
      tags: { enjeux: n.tags_enjeux, secteurs: n.tags_secteurs, metiers: n.tags_metiers, dispositifs: n.tags_dispositifs },
      faits: n.veille_sources.map((s) => ({ fait: s.fait, url: s.url, source: s.titre })),
      lien: lien(`/veille/${n.id}`),
    })),
  };
}
