import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CouleursFamille, Mentions } from "@/components/fiche-catalogue";
import { depuisSections, versSections, type Fiche } from "@/lib/fiche/schema";
import { heuresDe, type Alerte } from "@/lib/fiche/regles";
import { codeBaseProche, dateDuJour, estCodeEsme, nomFichierEsme, type FormationCatalogue } from "@/lib/fiche/codes-esme";
import type { ContexteCatalogue } from "@/lib/ia/prompts";
import { MODELES_PAR_DEFAUT } from "@/lib/ia/client";

/** Thématiques et formations déjà au catalogue, injectées (et mises en cache) dans le prompt. */
export async function contexteCatalogue(supabase: SupabaseClient): Promise<ContexteCatalogue> {
  const [{ data: thematiques }, { data: formations }] = await Promise.all([
    supabase.from("thematiques").select("code, libelle, famille"),
    supabase.from("catalogue_existant").select("ref, titre, duree_jours, modalite"),
  ]);
  return {
    thematiques: thematiques ?? [],
    formations: (formations ?? []).map((f) => ({ ...f, duree_jours: Number(f.duree_jours) })),
  };
}

export async function modeles(supabase: SupabaseClient): Promise<{ conception: string; courant: string }> {
  const { data } = await supabase.from("reglages").select("valeur").eq("cle", "modeles").maybeSingle();
  return { ...MODELES_PAR_DEFAUT, ...((data?.valeur as object) ?? {}) };
}

export async function mentions(supabase: SupabaseClient): Promise<Mentions> {
  const { data } = await supabase.from("reglages").select("valeur").eq("cle", "mentions").single();
  return data!.valeur as Mentions;
}

export type TraceGeneration = {
  idee: string;
  contraintes: Record<string, unknown>;
  modele: string;
  alertes: Alerte[];
  usage: Record<string, number>;
};

export class RefDejaPrise extends Error {}

export type OptionsCreation = {
  auteur: string;
  origine: "libre" | "import" | "mcp";
  motif: string;
  /** Réf. imposée : code ESME (« IA 100X2 ») ou réf. du catalogue (« IA 300 »). */
  ref?: string | null;
  /** Code de base du code ESME (« IA 100 ») ; sans lui, la formation du catalogue la plus proche est proposée, à valider. */
  codeBase?: string | null;
  client?: string | null;
};

/** Formations du catalogue imprimé, pour proposer un code de base. */
async function formationsCatalogue(supabase: SupabaseClient, thematique: string): Promise<FormationCatalogue[]> {
  const { data } = await supabase.from("catalogue_existant").select("ref, titre, thematique").eq("thematique", thematique);
  return (data ?? []) as FormationCatalogue[];
}

/**
 * Crée un programme, ses sections et sa version 1. Toutes les écritures passent par la RLS de
 * l'utilisateur. Sans réf. imposée, la formation reçoit un code ESME (code de base + X + numéro,
 * process d'enregistrement Inter / Intra). Une réf. imposée déjà prise lève `RefDejaPrise`.
 */
export async function creerProgramme(supabase: SupabaseClient, fiche: Fiche, options: OptionsCreation): Promise<string> {
  const imposee = options.ref?.trim() || null;
  const { data, error } = await supabase
    .from("programmes")
    .insert({
      ref: imposee && !estCodeEsme(imposee) ? imposee : null,
      thematique: fiche.thematique,
      titre: fiche.titre,
      duree_jours: fiche.duree_jours,
      duree_heures: heuresDe(fiche.duree_jours),
      modalite: fiche.modalite,
      catalogue: fiche.catalogue,
      dispositifs: fiche.dispositifs,
      origine: options.origine,
      version_courante: 1,
      cree_par: options.auteur,
      client: options.client?.trim() || null,
    })
    .select("id")
    .single();
  if (error?.code === "23505" && imposee) throw new RefDejaPrise(`La référence ${imposee} est déjà utilisée.`);
  if (!data) throw new Error(`Enregistrement du programme impossible : ${error?.message}`);
  const programmeId: string = data.id;

  // Code ESME : imposé (fiche déjà codée) ou attribué (prochain numéro libre de la base)
  if (!imposee || estCodeEsme(imposee)) {
    const base = options.codeBase ?? codeBaseProche(fiche.titre, fiche.thematique, await formationsCatalogue(supabase, fiche.thematique));
    const { error: e } = imposee
      ? await supabase.rpc("enregistrer_code_impose", { p_programme: programmeId, p_code: imposee })
      : await supabase.rpc("attribuer_code_esme", { p_programme: programmeId, p_code_base: base, p_a_valider: !options.codeBase });
    if (e) {
      await supabase.from("programmes").delete().eq("id", programmeId);
      if (e.code === "23505" && imposee) throw new RefDejaPrise(`Le code ${imposee} est déjà attribué.`);
      throw new Error(`Attribution du code ESME impossible : ${e.message}`);
    }
    if (imposee) {
      const { error: e2 } = await supabase.from("programmes").update({ ref: imposee }).eq("id", programmeId);
      if (e2) {
        await supabase.from("programmes").delete().eq("id", programmeId);
        if (e2.code === "23505") throw new RefDejaPrise(`La référence ${imposee} est déjà utilisée.`);
        throw new Error(`Enregistrement de la référence impossible : ${e2.message}`);
      }
    }
  }

  const sections = versSections(fiche).map((s) => ({ ...s, programme_id: programmeId }));
  const ecritures = await Promise.all([
    supabase.from("programme_sections").insert(sections),
    supabase.from("versions").insert({ programme_id: programmeId, numero: 1, snapshot: fiche, auteur: options.auteur, motif: options.motif }),
  ]);
  const echec = ecritures.find((e) => e.error);
  if (echec) throw new Error(`Enregistrement de la fiche incomplet : ${echec.error!.message}`);
  return programmeId;
}

/** Enregistre une fiche générée par IA, avec la trace de l'étape de pipeline. */
export async function enregistrerNouvelleFiche(
  supabase: SupabaseClient,
  fiche: Fiche,
  trace: TraceGeneration,
  auteur: string,
  codification: Pick<OptionsCreation, "codeBase" | "client"> = {},
): Promise<string> {
  const programmeId = await creerProgramme(supabase, fiche, { auteur, origine: "libre", motif: "Génération initiale par IA", ...codification });
  const { error } = await supabase.from("pipeline_etapes").insert({
    programme_id: programmeId,
    etape: "generation_fiche",
    ordre: 1,
    entree: { idee: trace.idee, contraintes: trace.contraintes },
    sortie: { alertes: trace.alertes, usage: trace.usage },
    modele: trace.modele,
    statut: "fait",
  });
  if (error) throw new Error(`Enregistrement de la fiche incomplet : ${error.message}`);
  return programmeId;
}

export type FicheChargee = {
  id: string;
  ref: string | null;
  client: string | null;
  statut: string;
  fiche: Fiche | null;
  /** Identifiant et date de mise à jour de chaque section (édition concurrente). */
  sections: Record<string, { id: string; maj: string }>;
  versionCourante: number;
  thematique: string | null;
  sousThematique: string;
  couleurs: CouleursFamille;
  mentions: Mentions;
  /** Dernière modification du programme ou d'une de ses sections (pied de la fiche). */
  majLe: string;
  generation: { idee: string; modele: string | null; alertes: Alerte[]; usage: Record<string, number> } | null;
};

const COULEURS_NEUTRES: CouleursFamille = {
  couleur_bandeau: "#174290",
  couleur_titre: "#FFFFFF",
  couleur_cartouche: "#F4ABBF",
  couleur_ref: "#EB63A0",
  couleur_plus: "#EB63A0",
};

/** Charge un programme lisible par l'utilisateur et reconstitue sa fiche (null si absent ou interdit). */
export async function chargerFiche(supabase: SupabaseClient, id: string): Promise<FicheChargee | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: p } = await supabase
    .from("programmes")
    .select(
      "id, ref, statut, titre, updated_at, thematique, duree_jours, modalite, catalogue, dispositifs, version_courante, client, thematiques(libelle, familles(couleur_bandeau, couleur_titre, couleur_cartouche, couleur_ref, couleur_plus))",
    )
    .eq("id", id)
    .maybeSingle();
  if (!p) return null;

  const [{ data: sections }, { data: etape }, m] = await Promise.all([
    supabase.from("programme_sections").select("id, type, contenu, updated_at").eq("programme_id", id),
    supabase.from("pipeline_etapes").select("entree, sortie, modele").eq("programme_id", id).eq("etape", "generation_fiche").maybeSingle(),
    mentions(supabase),
  ]);

  const t = p.thematiques as unknown as { libelle: string; familles: CouleursFamille } | null;
  let fiche: Fiche | null = null;
  if (sections?.length) {
    fiche = depuisSections(
      {
        titre: p.titre,
        thematique: p.thematique ?? "",
        duree_jours: Number(p.duree_jours ?? 1),
        modalite: p.modalite,
        catalogue: p.catalogue ?? "socle",
        dispositifs: p.dispositifs ?? [],
      },
      sections,
    );
  }
  const sortie = (etape?.sortie ?? {}) as { alertes?: Alerte[]; usage?: Record<string, number> };
  return {
    id: p.id,
    ref: p.ref,
    statut: p.statut,
    client: p.client ?? null,
    fiche,
    sections: Object.fromEntries((sections ?? []).map((s) => [s.type, { id: s.id, maj: s.updated_at }])),
    versionCourante: p.version_courante,
    thematique: p.thematique,
    sousThematique: t?.libelle ?? "",
    couleurs: t?.familles ?? COULEURS_NEUTRES,
    mentions: m,
    majLe: [p.updated_at as string, ...(sections ?? []).map((s) => s.updated_at as string)].sort().at(-1)!,
    generation: etape
      ? {
          idee: String((etape.entree as { idee?: string })?.idee ?? ""),
          modele: etape.modele,
          alertes: sortie.alertes ?? [],
          usage: sortie.usage ?? {},
        }
      : null,
  };
}

/**
 * Nom des fichiers exportés de la fiche : convention du process d'enregistrement
 * (« IA 100X2 - Intitulé court - CLIENT Inter - AAAA-MM-JJ ») pour une formation codée avec un
 * client, sinon « Réf. - Titre ».
 */
export function nomExportFiche(p: Pick<FicheChargee, "ref" | "client"> & { fiche: Fiche }): string {
  const dispositifs = p.fiche.dispositifs as string[];
  const type = dispositifs.includes("intra") ? "intra" : dispositifs.includes("inter") ? "inter" : null;
  return nomFichierEsme({ ref: p.ref, titre: p.fiche.titre, client: p.client, type, date: dateDuJour() }) ?? `${p.ref ?? "Fiche"} - ${p.fiche.titre}`;
}
