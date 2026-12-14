"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { confirmerEtape, ErreurPipeline, executerEtape, modifierSortieTexte } from "@/lib/pipeline/pipeline";

export type ResultatAction = { ok?: string; erreur?: string; statut?: "termine" | "erreur"; invalidees?: number };

const message = (e: unknown) => (e instanceof ErreurPipeline || e instanceof Error ? e.message : "Opération impossible.");

function rafraichir(programmeId: string) {
  revalidatePath(`/programmes/${programmeId}/pipeline`);
  revalidatePath(`/programmes/${programmeId}`);
}

/** Exécute (ou relance) une étape avec une précision facultative. Réservé à l'équipe pédagogique. */
export async function lancerEtape(programmeId: string, code: string, precision: string): Promise<ResultatAction> {
  const profil = await exigerRole("admin", "concepteur");
  if (!iaConfiguree()) return { erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur." };
  const supabase = await supabaseServeur();
  try {
    const r = await executerEtape(supabase, programmeId, code, { precision, profilId: profil.id });
    rafraichir(programmeId);
    return r.statut === "termine"
      ? { statut: "termine", invalidees: r.invalidees, ok: `${code} terminée.` }
      : { statut: "erreur", erreur: r.erreur };
  } catch (e) {
    rafraichir(programmeId);
    return { erreur: message(e) };
  }
}

/** Correction à la main d'une étape d'analyse. */
export async function corrigerEtape(programmeId: string, code: string, _: ResultatAction, form: FormData): Promise<ResultatAction> {
  await exigerRole("admin", "concepteur");
  const liste = (cle: string) => String(form.get(cle) ?? "").split("\n");
  const supabase = await supabaseServeur();
  try {
    const { invalidees } = await modifierSortieTexte(supabase, programmeId, code, {
      synthese: String(form.get("synthese") ?? ""),
      points_cles: liste("points_cles"),
      points_a_valider: liste("points_a_valider"),
    });
    rafraichir(programmeId);
    return { ok: invalidees ? `Correction enregistrée. ${invalidees} étape(s) suivante(s) à relancer.` : "Correction enregistrée." };
  } catch (e) {
    return { erreur: message(e) };
  }
}

/** Garde une étape « à relancer » telle quelle. */
export async function garderEtape(programmeId: string, code: string): Promise<ResultatAction> {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  try {
    await confirmerEtape(supabase, programmeId, code);
    rafraichir(programmeId);
    return { ok: "Étape conservée." };
  } catch (e) {
    return { erreur: message(e) };
  }
}
