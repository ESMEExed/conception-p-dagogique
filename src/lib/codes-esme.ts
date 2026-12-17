import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  codeBaseProche, dureeTableau, estCodeEsme, libelleClient, ligneTableauTexte, type FormationCatalogue,
} from "@/lib/fiche/codes-esme";

export type TypeFormation = "inter" | "intra" | null;

export type CodificationProgramme = {
  id: string;
  ref: string | null;
  titre: string;
  statut: string;
  thematique: string | null;
  codeBase: string | null;
  aValider: boolean;
  client: string | null;
  codeClient: string | null;
  parcours: string | null;
  type: TypeFormation;
  estCodeEsme: boolean;
  /** Réf. d'une formation du catalogue imprimé : elle garde son code (reprise telle quelle). */
  refCatalogue: boolean;
  /** Code de base proposé (formation du catalogue la plus proche) si la formation n'a pas encore de code ESME. */
  baseProposee: string | null;
  /** Ligne prête à coller dans le Tableau de suivi des références (formations codées seulement). */
  ligneTableau: string | null;
};

const typeDe = (dispositifs: string[] | null): TypeFormation =>
  dispositifs?.includes("intra") ? "intra" : dispositifs?.includes("inter") ? "inter" : null;

/** État de la codification d'une formation, avec la ligne du Tableau de suivi. */
export async function codification(supabase: SupabaseClient, id: string): Promise<CodificationProgramme | null> {
  const { data: p } = await supabase
    .from("programmes")
    .select("id, ref, titre, statut, thematique, duree_jours, dispositifs, code_base, code_base_a_valider, client, code_client, parcours_ordre, updated_at, thematiques(familles(libelle)), programme_formateurs(profils(nom))")
    .eq("id", id)
    .maybeSingle();
  if (!p) return null;
  const [{ data: cat }, { data: catalogue }] = await Promise.all([
    p.ref ? supabase.from("catalogue_existant").select("ref").eq("ref", p.ref).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("catalogue_existant").select("ref, titre, thematique").eq("thematique", p.thematique ?? ""),
  ]);
  const type = typeDe(p.dispositifs as string[]);
  const code = estCodeEsme(p.ref);
  const famille = (p.thematiques as unknown as { familles: { libelle: string } | null } | null)?.familles?.libelle ?? "";
  const formateurs = ((p.programme_formateurs ?? []) as unknown as { profils: { nom: string } | null }[])
    .map((f) => f.profils?.nom?.trim().split(/\s+/).at(-1)?.toLocaleUpperCase("fr-FR"))
    .filter(Boolean)
    .join(", ");
  return {
    id: p.id,
    ref: p.ref,
    titre: p.titre,
    statut: p.statut,
    thematique: p.thematique,
    codeBase: p.code_base,
    aValider: p.code_base_a_valider,
    client: p.client,
    codeClient: p.code_client,
    parcours: p.parcours_ordre,
    type,
    estCodeEsme: code,
    refCatalogue: Boolean(cat),
    baseProposee: !code && p.thematique ? codeBaseProche(p.titre, p.thematique, (catalogue ?? []) as FormationCatalogue[]) : null,
    ligneTableau: code
      ? ligneTableauTexte({
          code: p.ref!,
          domaine: famille,
          duree: dureeTableau(p.duree_jours === null ? null : Number(p.duree_jours)),
          intitule: p.titre,
          formateur: formateurs || "A définir",
          client: libelleClient(p.client, type),
          codeClient: p.code_client ?? "",
          parcours: p.parcours_ordre ?? "",
          date: new Date().toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
          observation: p.code_base_a_valider ? "Code de base à valider" : "",
        })
      : null,
  };
}

export type CandidatCodification = { id: string; ref: string | null; titre: string; statut: string; baseProposee: string };

/**
 * Formations en conception (non publiées) qui n'ont pas encore de code ESME, hors formations du
 * catalogue reprises telles quelles (leur réf. est celle du catalogue imprimé).
 */
export async function formationsACoder(supabase: SupabaseClient): Promise<CandidatCodification[]> {
  const [{ data: progs }, { data: catalogue }] = await Promise.all([
    supabase.from("programmes").select("id, ref, titre, statut, thematique").neq("statut", "publie").order("ref"),
    supabase.from("catalogue_existant").select("ref, titre, thematique"),
  ]);
  const refsCatalogue = new Set((catalogue ?? []).map((c) => c.ref));
  return (progs ?? [])
    .filter((p) => !estCodeEsme(p.ref) && !(p.ref && refsCatalogue.has(p.ref)) && p.thematique)
    .map((p) => ({
      id: p.id,
      ref: p.ref,
      titre: p.titre,
      statut: p.statut,
      baseProposee: codeBaseProche(p.titre, p.thematique!, (catalogue ?? []) as FormationCatalogue[]),
    }));
}

export type CodeRegistre = {
  code: string;
  source: "forge" | "tableau";
  observation: string;
  attribue_le: string;
  programme: { id: string; titre: string; statut: string } | null;
};

export async function registreCodes(supabase: SupabaseClient): Promise<CodeRegistre[]> {
  const { data } = await supabase
    .from("codes_esme")
    .select("code, source, observation, attribue_le, code_base, numero, programmes(id, titre, statut)")
    .order("code_base")
    .order("numero");
  return (data ?? []).map((c) => ({ ...c, programme: c.programmes as unknown as CodeRegistre["programme"] }));
}
