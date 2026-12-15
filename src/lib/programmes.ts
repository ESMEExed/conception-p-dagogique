import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CouleursFamille, Mentions } from "@/components/fiche-catalogue";
import { depuisSections, versSections, type Fiche } from "@/lib/fiche/schema";
import { heuresDe, prochaineRef, type Alerte } from "@/lib/fiche/regles";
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

/** Toutes les références déjà prises (catalogue imprimé + programmes Forge). */
async function refsPrises(supabase: SupabaseClient, thematique: string): Promise<string[]> {
  const [{ data: cat }, { data: prog }] = await Promise.all([
    supabase.from("catalogue_existant").select("ref").eq("thematique", thematique),
    supabase.from("programmes").select("ref").eq("thematique", thematique).not("ref", "is", null),
  ]);
  return [...(cat ?? []), ...(prog ?? [])].map((r) => r.ref as string);
}

export type TraceGeneration = {
  idee: string;
  contraintes: Record<string, unknown>;
  modele: string;
  alertes: Alerte[];
  usage: Record<string, number>;
};

export class RefDejaPrise extends Error {}

/**
 * Crée un programme (réf. imposée ou attribuée), ses sections et sa version 1.
 * Toutes les écritures passent par la RLS de l'utilisateur.
 * Une réf. imposée déjà prise lève `RefDejaPrise` ; sinon on retente avec la suivante.
 */
export async function creerProgramme(
  supabase: SupabaseClient,
  fiche: Fiche,
  options: { auteur: string; origine: "libre" | "import" | "mcp"; motif: string; ref?: string | null },
): Promise<string> {
  let programmeId: string | null = null;
  for (let essai = 0; essai < 3 && !programmeId; essai++) {
    const ref = options.ref ?? prochaineRef(fiche.thematique, await refsPrises(supabase, fiche.thematique));
    const { data, error } = await supabase
      .from("programmes")
      .insert({
        ref,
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
      })
      .select("id")
      .single();
    if (data) programmeId = data.id;
    else if (error?.code === "23505" && options.ref) throw new RefDejaPrise(`La référence ${options.ref} est déjà utilisée.`);
    else if (error?.code !== "23505") throw new Error(`Enregistrement du programme impossible : ${error?.message}`);
  }
  if (!programmeId) throw new Error("Aucune référence libre n’a pu être attribuée.");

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
): Promise<string> {
  const programmeId = await creerProgramme(supabase, fiche, { auteur, origine: "libre", motif: "Génération initiale par IA" });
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
      "id, ref, statut, titre, updated_at, thematique, duree_jours, modalite, catalogue, dispositifs, version_courante, thematiques(libelle, familles(couleur_bandeau, couleur_titre, couleur_cartouche, couleur_ref, couleur_plus))",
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
