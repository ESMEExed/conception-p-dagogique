"use server";
import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree, messageErreurIA } from "@/lib/ia/client";
import { aReprendre, chargerLivrables, ouvrirLivrables } from "@/lib/livrables/livrables";
import { poursuivreEnArrierePlan } from "@/lib/livrables/arriere-plan";
import { RUBRIQUES_FICHIERS, cheminFichier, nomFichierValide, type RubriqueFichier } from "@/lib/livrables/fichiers";
import type { TypeLivrable } from "@/lib/livrables/schemas";
import { ErreurSource, lireSupport, MODES_SOURCE, type ModeSource, type SourceSupport } from "@/lib/livrables/source";

const uuid = z.uuid();

function chemins(id: string) {
  for (const s of ["", "/support", "/exercices", "/deroule"]) revalidatePath(`/programmes/${id}${s}`);
}

/** Lit le support déposé par le formateur, base de la génération. */
async function supportDuFormateur(supabase: Awaited<ReturnType<typeof supabaseServeur>>, id: string, base: { fichierId: string; mode: ModeSource }): Promise<SourceSupport | { erreur: string }> {
  if (!uuid.safeParse(base.fichierId).success || !MODES_SOURCE.includes(base.mode)) return { erreur: "Support du formateur introuvable." };
  const { data: f } = await supabase.from("programme_fichiers").select("id, nom, chemin").eq("id", base.fichierId).eq("programme_id", id).maybeSingle();
  if (!f) return { erreur: "Support du formateur introuvable." };
  const { data: blob, error } = await supabase.storage.from("livrables").download(f.chemin);
  if (error || !blob) return { erreur: "Le support du formateur n’a pas pu être lu dans le stockage." };
  try {
    const { diapos } = await lireSupport(f.nom, new Uint8Array(await blob.arrayBuffer()));
    return { fichier_id: f.id, nom: f.nom, mode: base.mode, diapos };
  } catch (e) {
    return { erreur: e instanceof ErreurSource ? e.message : "Lecture du support impossible." };
  }
}

/**
 * Lance la génération : « support » produit la présentation PowerPoint et la fiche mémo,
 * « exercices » le livret d'exercices et ses corrigés. La longueur suit la durée des modules.
 * Avec `base`, le support part du fichier déposé par le formateur : remis au graphisme ESME
 * (« reprise ») ou remis au graphisme et étoffé (« etoffer »).
 */
export async function genererLivrable(id: string, rubrique: "support" | "exercices", base?: { fichierId: string; mode: ModeSource }): Promise<{ erreur?: string }> {
  const profil = await exigerRole("admin", "concepteur");
  if (!uuid.safeParse(id).success) return { erreur: "Formation introuvable." };
  if (!iaConfiguree()) return { erreur: "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur." };
  const supabase = await supabaseServeur();
  let source: SourceSupport | null = null;
  if (base) {
    const s = await supportDuFormateur(supabase, id, base);
    if ("erreur" in s) return s;
    source = s;
  }
  const types: TypeLivrable[] = rubrique === "support" ? ["support", "memo"] : ["exercices"];
  const existants = await chargerLivrables(supabase, id);
  if (types.some((t) => existants[t]?.statut === "en_redaction" && !aReprendre(existants[t]!))) {
    return { erreur: "Une génération est déjà en cours pour cette rubrique." };
  }
  try {
    await ouvrirLivrables(supabase, id, types, profil.id, source);
    await poursuivreEnArrierePlan(id);
  } catch (e) {
    return { erreur: messageErreurIA(e) };
  }
  chemins(id);
  return {};
}

/** Appelé par la page pendant la génération : reprend la suite si plus aucun processus ne rédige. */
export async function reprendreLivrables(id: string): Promise<{ termine: boolean }> {
  await exigerRole();
  if (!uuid.safeParse(id).success) return { termine: true };
  const supabase = await supabaseServeur();
  const livrables = Object.values(await chargerLivrables(supabase, id));
  const enCours = livrables.filter((l) => l.statut === "en_redaction");
  if (!enCours.length) return { termine: true };
  if (iaConfiguree() && enCours.some((l) => aReprendre(l))) await poursuivreEnArrierePlan(id);
  return { termine: false };
}

// ---------------- Fichiers déposés ----------------

/** Prépare le dépôt direct du fichier dans le stockage (le navigateur l'envoie lui-même). */
export async function preparerDepot(id: string, rubrique: RubriqueFichier, nom: string): Promise<{ chemin?: string; url?: string; erreur?: string }> {
  await exigerRole();
  if (!uuid.safeParse(id).success || !RUBRIQUES_FICHIERS.includes(rubrique)) return { erreur: "Dépôt impossible." };
  if (!nomFichierValide(nom)) return { erreur: "Nom de fichier invalide." };
  const supabase = await supabaseServeur();
  const chemin = cheminFichier(id, nom);
  const { data, error } = await supabase.storage.from("livrables").createSignedUploadUrl(chemin);
  if (error || !data) return { erreur: "Vous ne pouvez pas déposer de fichier sur cette formation." };
  return { chemin, url: data.signedUrl };
}

/** Enregistre le fichier déposé dans la rubrique (après l'envoi par le navigateur). */
export async function enregistrerDepot(id: string, rubrique: RubriqueFichier, chemin: string, nom: string, typeMime: string): Promise<{ erreur?: string }> {
  const profil = await exigerRole();
  if (!uuid.safeParse(id).success || !RUBRIQUES_FICHIERS.includes(rubrique) || !chemin.startsWith(`${id}/`)) return { erreur: "Dépôt impossible." };
  const supabase = await supabaseServeur();
  const dossier = chemin.slice(0, chemin.lastIndexOf("/"));
  const { data: objets } = await supabase.storage.from("livrables").list(dossier, { search: chemin.slice(chemin.lastIndexOf("/") + 1) });
  const objet = objets?.find((o) => `${dossier}/${o.name}` === chemin);
  if (!objet) return { erreur: "Le fichier n’a pas été reçu : réessayez." };
  const { error } = await supabase.from("programme_fichiers").insert({
    programme_id: id, rubrique, nom: nom.slice(0, 200), chemin, taille: Number(objet.metadata?.size ?? 0), type_mime: typeMime.slice(0, 120) || null, depose_par: profil.id,
  });
  if (error) {
    await supabase.storage.from("livrables").remove([chemin]);
    return { erreur: "Vous ne pouvez pas déposer de fichier sur cette formation." };
  }
  chemins(id);
  return {};
}

export async function supprimerFichier(id: string, fichierId: string): Promise<{ erreur?: string }> {
  await exigerRole("admin", "concepteur");
  if (!uuid.safeParse(id).success || !uuid.safeParse(fichierId).success) return { erreur: "Fichier introuvable." };
  const supabase = await supabaseServeur();
  const { data: f } = await supabase.from("programme_fichiers").select("chemin").eq("id", fichierId).eq("programme_id", id).maybeSingle();
  if (!f) return { erreur: "Fichier introuvable." };
  const { error } = await supabase.from("programme_fichiers").delete().eq("id", fichierId);
  if (error) return { erreur: error.message };
  await supabase.storage.from("livrables").remove([f.chemin]);
  chemins(id);
  return {};
}

/** Désigne (ou retire) le fichier comme version finale de la rubrique, déposée telle quelle. */
export async function marquerFinal(id: string, fichierId: string, final: boolean): Promise<{ erreur?: string }> {
  await exigerRole("admin", "concepteur");
  if (!uuid.safeParse(id).success || !uuid.safeParse(fichierId).success) return { erreur: "Fichier introuvable." };
  const supabase = await supabaseServeur();
  const { data: f } = await supabase.from("programme_fichiers").select("rubrique").eq("id", fichierId).eq("programme_id", id).maybeSingle();
  if (!f) return { erreur: "Fichier introuvable." };
  if (final) {
    // Un seul fichier final par rubrique
    await supabase.from("programme_fichiers").update({ final: false }).eq("programme_id", id).eq("rubrique", f.rubrique).eq("final", true);
  }
  const { error } = await supabase.from("programme_fichiers").update({ final }).eq("id", fichierId);
  if (error) return { erreur: "Modification impossible." };
  chemins(id);
  return {};
}
