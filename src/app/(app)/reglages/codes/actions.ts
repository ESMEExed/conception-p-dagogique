"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { MOTIF_CODE_ESME, normaliserCodeBase } from "@/lib/fiche/codes-esme";

export type EtatLot = { ok?: string; erreur?: string; details?: string[] };

/**
 * Passe des formations en conception à la codification ESME : pour chaque formation cochée, un
 * code « base + X + numéro » est attribué avec la base choisie. Les formations publiées sont
 * refusées par la base de données.
 */
export async function attribuerCodesEnLot(_: EtatLot, form: FormData): Promise<EtatLot> {
  await exigerRole("admin", "concepteur");
  const ids = form.getAll("programme").map(String);
  if (!ids.length) return { erreur: "Cochez au moins une formation." };
  const supabase = await supabaseServeur();
  const details: string[] = [];
  let ok = 0;
  for (const id of ids) {
    const brut = String(form.get(`base_${id}`) ?? "");
    const base = normaliserCodeBase(brut);
    const { data: p } = await supabase.from("programmes").select("ref, titre, thematique").eq("id", id).maybeSingle();
    if (!p) continue;
    if (!base) { details.push(`${p.titre} : code de base « ${brut} » invalide (format IA 100).`); continue; }
    if (base.split(" ")[0] !== p.thematique) { details.push(`${p.titre} : ${base} ne commence pas par sa thématique (${p.thematique}).`); continue; }
    const { data, error } = await supabase.rpc("attribuer_code_esme", { p_programme: id, p_code_base: base, p_a_valider: false });
    if (error) details.push(`${p.titre} : ${error.message}`);
    else { ok++; details.push(`${p.ref ?? "sans réf."} → ${data} : ${p.titre}`); }
  }
  revalidatePath("/reglages/codes");
  revalidatePath("/programmes");
  return { ok: `${ok} code(s) attribué(s).`, details };
}

/** Codes déjà attribués dans le Tableau de suivi des références : Forge ne les attribuera jamais. */
export async function noterCodesTableau(_: EtatLot, form: FormData): Promise<EtatLot> {
  await exigerRole("admin", "concepteur");
  const lus = String(form.get("codes") ?? "")
    .split(/[\n,;\t]+/)
    .map((c) => c.trim().toUpperCase().replace(/^([A-Z]{2,6})\s*-?\s*(\d{3})\s*X\s*0*(\d+)$/, "$1 $2X$3"))
    .filter(Boolean);
  const invalides = lus.filter((c) => !MOTIF_CODE_ESME.test(c));
  if (invalides.length) return { erreur: `Codes invalides (format IA 100X2) : ${invalides.slice(0, 10).join(", ")}${invalides.length > 10 ? "…" : ""}.` };
  if (!lus.length) return { erreur: "Collez au moins un code." };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc("noter_codes_tableau", {
    p_codes: [...new Set(lus)],
    p_observation: String(form.get("observation") ?? "").trim().slice(0, 200) || "Déjà attribué dans le Tableau de suivi des références",
  });
  if (error) return { erreur: error.message };
  revalidatePath("/reglages/codes");
  return { ok: `${data} code(s) ajouté(s) au registre ; ${lus.length - (data as number)} y étaient déjà.` };
}
