"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { ErreurLecture, TAILLE_MAX } from "@/lib/import/lecture";
import { chargerImport, choisirFeuille, deposerFichier, enregistrerParametrage, executerImport } from "@/lib/import/import";
import type { Correspondances } from "@/lib/import/tableau";

export type EtatDepot = { erreur?: string };

export async function deposer(_: EtatDepot, form: FormData): Promise<EtatDepot> {
  await exigerRole("admin", "concepteur");
  const fichier = form.get("fichier");
  if (!(fichier instanceof File) || !fichier.size) return { erreur: "Choisissez un fichier à importer." };
  if (fichier.size > TAILLE_MAX) return { erreur: "Fichier trop volumineux (4 Mo au maximum)." };

  const supabase = await supabaseServeur();
  let id: string;
  try {
    id = await deposerFichier(supabase, fichier.name, new Uint8Array(await fichier.arrayBuffer()));
  } catch (e) {
    if (!(e instanceof ErreurLecture)) console.error("Import :", e);
    return { erreur: e instanceof Error ? e.message : "Lecture du fichier impossible." };
  }
  redirect(`/import/${id}`);
}

async function importCourant(id: string) {
  const profil = await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const imp = await chargerImport(supabase, id);
  if (!imp) throw new Error("Import introuvable.");
  return { profil, supabase, imp };
}

export async function changerFeuille(id: string, form: FormData): Promise<void> {
  const { supabase, imp } = await importCourant(id);
  await choisirFeuille(supabase, imp, String(form.get("feuille") ?? ""));
  revalidatePath(`/import/${id}`);
}

export async function appliquerParametrage(id: string, form: FormData): Promise<void> {
  const { supabase, imp } = await importCourant(id);
  const colonnes = imp.parametrage.feuilles.find((f) => f.nom === imp.parametrage.feuille)?.colonnes ?? [];
  const correspondances = Object.fromEntries(
    colonnes.map((c, i) => [c, String(form.get(`col_${i}`) ?? imp.parametrage.correspondances[c] ?? "")]),
  ) as Correspondances;
  const catalogue = form.get("catalogue") === "niche" ? "niche" : "socle";
  await enregistrerParametrage(supabase, imp, correspondances, {
    thematique: String(form.get("thematique") ?? ""),
    catalogue,
    modalite: String(form.get("modalite") ?? "Présentiel").slice(0, 60) || "Présentiel",
  });
  revalidatePath(`/import/${id}`);
}

export async function importer(id: string, form: FormData): Promise<void> {
  const { profil, supabase, imp } = await importCourant(id);
  const numeros = new Set(form.getAll("ligne").map(Number).filter(Number.isInteger));
  if (numeros.size) await executerImport(supabase, imp, numeros, profil.id);
  revalidatePath(`/import/${id}`);
  revalidatePath("/programmes");
  revalidatePath("/cartographie");
  redirect(`/import/${id}?fait=1`);
}

export async function supprimerImport(id: string): Promise<void> {
  const { supabase } = await importCourant(id);
  await supabase.from("imports").delete().eq("id", id);
  revalidatePath("/import");
  redirect("/import");
}
