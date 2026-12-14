import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FicheSchema, SECTIONS, type Fiche, type TypeSection } from "@/lib/fiche/schema";
import { heuresDe, normaliser } from "@/lib/fiche/regles";
import { validerSection } from "@/lib/fiche/texte";
import { chargerFiche } from "@/lib/programmes";

export type Resultat = { erreur?: string; version?: number };

export const estSection = (t: string): t is TypeSection => (SECTIONS as readonly string[]).includes(t);

/** Le programme est-il modifiable par l'utilisateur courant (rôle, attribution, statut) ? */
export async function peutEditer(supabase: SupabaseClient, programmeId: string): Promise<boolean> {
  const { data } = await supabase.rpc("peut_editer_programme", { p_programme: programmeId });
  return data === true;
}

/** Instantané complet de la fiche, enregistré comme nouvelle version. */
async function versionner(supabase: SupabaseClient, programmeId: string, motif: string): Promise<Resultat> {
  const p = await chargerFiche(supabase, programmeId);
  if (!p?.fiche) return { erreur: "Programme introuvable." };
  const { data, error } = await supabase.rpc("nouvelle_version", {
    p_programme: programmeId,
    p_snapshot: { ...p.fiche, ref: p.ref },
    p_motif: motif,
  });
  if (error) return { erreur: `Version non enregistrée : ${error.message}` };
  return { version: data as number };
}

/**
 * Enregistre une section. `majLue` est la date de mise à jour de la section au moment où
 * l'éditeur l'a ouverte : si quelqu'un l'a modifiée entre-temps, on refuse plutôt que
 * d'écraser son travail.
 */
export async function enregistrerSection(
  supabase: SupabaseClient,
  programmeId: string,
  type: TypeSection,
  valeurBrute: unknown,
  motif: string,
  majLue?: string,
): Promise<Resultat> {
  const p = await chargerFiche(supabase, programmeId);
  if (!p?.fiche) return { erreur: "Programme introuvable." };
  if (!(await peutEditer(supabase, programmeId))) return { erreur: "Vous ne pouvez pas modifier ce programme dans son état actuel." };

  // Normalisation sur la fiche entière (prérequis, méthodes, programme), puis on garde la section.
  const valeur = normaliser({ ...p.fiche, [type]: valeurBrute } as Fiche)[type];
  const erreur = validerSection(type, valeur);
  if (erreur) return { erreur };

  let requete = supabase
    .from("programme_sections")
    .update({ contenu: { valeur } })
    .eq("programme_id", programmeId)
    .eq("type", type);
  if (majLue) requete = requete.eq("updated_at", majLue);
  const { data, error } = await requete.select("id");
  if (error) return { erreur: error.message };
  if (!data?.length) {
    return { erreur: "Cette section a été modifiée entre-temps par quelqu’un d’autre. Rechargez la page pour voir sa version." };
  }
  return versionner(supabase, programmeId, motif);
}

export type EnTete = {
  titre: string;
  duree_jours: number;
  modalite: string;
  catalogue: "socle" | "niche";
  dispositifs: Fiche["dispositifs"];
};

export async function enregistrerEnTete(supabase: SupabaseClient, programmeId: string, e: EnTete): Promise<Resultat> {
  if (!(await peutEditer(supabase, programmeId))) return { erreur: "Vous ne pouvez pas modifier ce programme dans son état actuel." };
  const lu = FicheSchema.pick({ titre: true, duree_jours: true, modalite: true, catalogue: true, dispositifs: true }).safeParse(e);
  if (!lu.success || !e.titre.trim()) return { erreur: "En-tête invalide : vérifiez le titre et la durée." };
  const duree = Math.max(0.5, Math.round(e.duree_jours * 2) / 2);
  const { error } = await supabase
    .from("programmes")
    .update({
      titre: e.titre.trim().replace(/\.$/, ""),
      duree_jours: duree,
      duree_heures: heuresDe(duree),
      modalite: e.modalite.trim(),
      catalogue: e.catalogue,
      dispositifs: [...new Set(e.dispositifs)],
    })
    .eq("id", programmeId);
  if (error) return { erreur: error.message };
  return versionner(supabase, programmeId, "En-tête modifié");
}

/** Restaure le contenu d'une version antérieure (crée une nouvelle version, l'historique reste intact). */
export async function restaurerVersion(supabase: SupabaseClient, programmeId: string, numero: number): Promise<Resultat> {
  if (!(await peutEditer(supabase, programmeId))) return { erreur: "Vous ne pouvez pas modifier ce programme dans son état actuel." };
  const { data: v } = await supabase
    .from("versions")
    .select("snapshot")
    .eq("programme_id", programmeId)
    .eq("numero", numero)
    .maybeSingle();
  const lu = FicheSchema.safeParse(v?.snapshot);
  if (!lu.success) return { erreur: "Version introuvable ou illisible." };
  const f = lu.data;

  const { error: e1 } = await supabase
    .from("programmes")
    .update({
      titre: f.titre,
      duree_jours: f.duree_jours,
      duree_heures: heuresDe(f.duree_jours),
      modalite: f.modalite,
      catalogue: f.catalogue,
      dispositifs: f.dispositifs,
    })
    .eq("id", programmeId);
  if (e1) return { erreur: e1.message };
  for (const type of SECTIONS) {
    const { error } = await supabase
      .from("programme_sections")
      .update({ contenu: { valeur: f[type] } })
      .eq("programme_id", programmeId)
      .eq("type", type);
    if (error) return { erreur: error.message };
  }
  return versionner(supabase, programmeId, `Restauration de la version ${numero}`);
}
