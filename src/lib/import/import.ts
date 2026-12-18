import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerProgramme, RefDejaPrise } from "@/lib/programmes";
import { convertirLigne, type Conversion, type ContexteConversion, type Defauts } from "./conversion";
import { lireFichier, type Feuille, type TypeFichier } from "./lecture";
import { normaliser, suggererCorrespondances, CIBLES, type Cible, type Correspondances } from "./tableau";

/** Ce qui est conservé de la lecture : la structure des feuilles et le paramétrage (pas le fichier). */
export type Parametrage = {
  feuilles: { nom: string; colonnes: string[]; entete: number; document?: boolean; nb: number }[];
  feuille: string;
  correspondances: Correspondances;
  defauts: Defauts;
};

export type LigneImport = {
  id: string;
  numero: number;
  valeurs: Record<string, string>;
  statut: "en_attente" | "cree" | "ignoree" | "erreur";
  message: string;
  objetId: string | null;
};

export type ImportCharge = {
  id: string;
  fichier: string;
  type: TypeFichier;
  statut: string;
  creeLe: string;
  parametrage: Parametrage;
  lignes: LigneImport[];
};

const DEFAUTS: Defauts = { thematique: "", catalogue: "socle", modalite: "Présentiel" };

/** Pour une feuille issue d'un Word / PDF, les colonnes sont déjà des champs Forge. */
function correspondancesInitiales(f: Feuille | Parametrage["feuilles"][number]): Correspondances {
  if (f.document) return Object.fromEntries(f.colonnes.map((c) => [c, c in CIBLES ? (c as Cible) : ""]));
  return suggererCorrespondances(f.colonnes);
}

export async function libellesThematiques(supabase: SupabaseClient): Promise<{ code: string; libelle: string }[]> {
  const { data } = await supabase.from("thematiques").select("code, libelle").order("ordre");
  return data ?? [];
}

/** Lit le fichier, enregistre l'import et ses lignes ; renvoie l'identifiant de l'import. */
export async function deposerFichier(supabase: SupabaseClient, nom: string, octets: Uint8Array): Promise<string> {
  const thematiques = await libellesThematiques(supabase);
  const lecture = await lireFichier(nom, octets, [...new Set(thematiques.map((t) => t.libelle))]);
  // Feuille proposée : celle qui a le plus de lignes reconnues comme formations (colonne titre)
  const scores = lecture.feuilles.map((f) => {
    const corr = correspondancesInitiales(f);
    const colTitre = Object.keys(corr).find((c) => corr[c] === "titre");
    return colTitre ? f.lignes.filter((l) => l.valeurs[colTitre]).length : 0;
  });
  const choisie = lecture.feuilles[scores.indexOf(Math.max(...scores))];
  const parametrage: Parametrage = {
    feuilles: lecture.feuilles.map(({ nom, colonnes, entete, document, lignes }) => ({ nom, colonnes, entete, document, nb: lignes.length })),
    feuille: choisie.nom,
    correspondances: correspondancesInitiales(choisie),
    defauts: DEFAUTS,
  };
  const nbLignes = lecture.feuilles.reduce((n, f) => n + f.lignes.length, 0);
  const { data: imp, error } = await supabase
    .from("imports")
    .insert({ fichier: nom.slice(0, 200), type: lecture.type, cible: "programmes", mapping: parametrage, nb_lignes: nbLignes })
    .select("id")
    .single();
  if (error || !imp) throw new Error(`Enregistrement de l’import impossible : ${error?.message}`);

  const lignes = lecture.feuilles.flatMap((f) =>
    f.lignes.map((l) => ({ import_id: imp.id, feuille: f.nom, numero: l.numero, donnees: l.valeurs })),
  );
  for (let i = 0; i < lignes.length; i += 500) {
    const { error: e } = await supabase.from("import_lignes").insert(lignes.slice(i, i + 500));
    if (e) {
      await supabase.from("imports").delete().eq("id", imp.id);
      throw new Error(`Enregistrement des lignes impossible : ${e.message}`);
    }
  }
  await supabase.rpc("journaliser", {
    p_action: "import_depot",
    p_objet_type: "import",
    p_objet_id: imp.id,
    p_details: { type: lecture.type, feuilles: lecture.feuilles.length, lignes: nbLignes },
  });
  return imp.id;
}

export async function chargerImport(supabase: SupabaseClient, id: string): Promise<ImportCharge | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: imp } = await supabase.from("imports").select("id, fichier, type, statut, mapping, created_at").eq("id", id).maybeSingle();
  if (!imp) return null;
  const parametrage = imp.mapping as Parametrage;
  const { data: lignes } = await supabase
    .from("import_lignes")
    .select("id, numero, donnees, statut, message, objet_cree_id")
    .eq("import_id", id)
    .eq("feuille", parametrage.feuille)
    .order("numero");
  return {
    id: imp.id,
    fichier: imp.fichier,
    type: imp.type as TypeFichier,
    statut: imp.statut,
    creeLe: imp.created_at,
    parametrage,
    lignes: (lignes ?? []).map((l) => ({
      id: l.id,
      numero: l.numero,
      valeurs: l.donnees as Record<string, string>,
      statut: l.statut as LigneImport["statut"],
      message: l.message,
      objetId: l.objet_cree_id,
    })),
  };
}

/** Change de feuille : la correspondance est recalculée pour ses colonnes. */
export async function choisirFeuille(supabase: SupabaseClient, imp: ImportCharge, nom: string): Promise<void> {
  const f = imp.parametrage.feuilles.find((x) => x.nom === nom);
  if (!f) throw new Error("Feuille inconnue.");
  const parametrage: Parametrage = { ...imp.parametrage, feuille: nom, correspondances: correspondancesInitiales(f) };
  const { error } = await supabase.from("imports").update({ mapping: parametrage }).eq("id", imp.id);
  if (error) throw new Error(error.message);
}

export async function enregistrerParametrage(
  supabase: SupabaseClient,
  imp: ImportCharge,
  correspondances: Correspondances,
  defauts: Defauts,
): Promise<void> {
  const colonnes = imp.parametrage.feuilles.find((f) => f.nom === imp.parametrage.feuille)?.colonnes ?? [];
  const propres: Correspondances = Object.fromEntries(
    colonnes.map((c) => [c, correspondances[c] in CIBLES ? correspondances[c] : ""] as const),
  );
  const { error } = await supabase
    .from("imports")
    .update({ mapping: { ...imp.parametrage, correspondances: propres, defauts } satisfies Parametrage })
    .eq("id", imp.id);
  if (error) throw new Error(error.message);
}

export type Apercu = { ligne: LigneImport; conversion: Conversion; doublon: string | null };

/** Prévisualisation : conversion de chaque ligne et détection des doublons avec Forge. */
export async function apercu(supabase: SupabaseClient, imp: ImportCharge): Promise<Apercu[]> {
  const [thematiques, { data: existants }] = await Promise.all([
    libellesThematiques(supabase),
    supabase.from("programmes").select("id, ref, titre"),
  ]);
  const ctx: ContexteConversion = { thematiques, defauts: imp.parametrage.defauts };
  const refs = new Map((existants ?? []).filter((p) => p.ref).map((p) => [p.ref as string, p.id as string]));
  const titres = new Map((existants ?? []).map((p) => [normaliser(p.titre), p.id as string]));
  const vus = new Set<string>();
  return imp.lignes.map((ligne) => {
    const conversion = convertirLigne(ligne.valeurs, imp.parametrage.correspondances, ctx);
    let doublon: string | null = null;
    if (conversion.statut === "pret" && ligne.statut !== "cree") {
      const t = normaliser(conversion.fiche.titre);
      if (conversion.ref && refs.has(conversion.ref)) doublon = `Réf. ${conversion.ref} déjà présente dans ESME Forge.`;
      else if (titres.has(t)) doublon = "Un programme portant ce titre existe déjà dans ESME Forge.";
      else if (vus.has(t)) doublon = "Titre en double dans le fichier.";
      vus.add(t);
    }
    return { ligne, conversion, doublon };
  });
}

export type BilanImport = { crees: number; ignorees: number; erreurs: number };

/**
 * Crée les programmes des lignes choisies (en brouillon, origine « import »). Chaque ligne
 * reçoit son compte rendu ; une ligne déjà créée n'est jamais recréée.
 */
export async function executerImport(
  supabase: SupabaseClient,
  imp: ImportCharge,
  numeros: Set<number>,
  auteur: string,
): Promise<BilanImport> {
  const bilan: BilanImport = { crees: 0, ignorees: 0, erreurs: 0 };
  for (const { ligne, conversion, doublon } of await apercu(supabase, imp)) {
    if (ligne.statut === "cree" || !numeros.has(ligne.numero)) continue;
    let maj: { statut: LigneImport["statut"]; message: string; objet_cree_type?: string; objet_cree_id?: string };
    if (conversion.statut !== "pret") maj = { statut: conversion.statut, message: conversion.message };
    else if (doublon) maj = { statut: "ignoree", message: doublon };
    else {
      const origine = `Importé depuis « ${imp.fichier} »${imp.parametrage.feuilles.length > 1 ? `, feuille « ${imp.parametrage.feuille} »` : ""}, ${imp.type === "pdf" ? "page" : "ligne"} ${ligne.numero}.`;
      const fiche = { ...conversion.fiche, note_conception: [conversion.fiche.note_conception, origine].filter(Boolean).join("\n") };
      try {
        const id = await creerProgramme(supabase, fiche, { auteur, origine: "import", motif: "Import", ref: conversion.ref, codeBase: conversion.codeBase });
        maj = { statut: "cree", message: conversion.avertissements.join(" "), objet_cree_type: "programme", objet_cree_id: id };
      } catch (e) {
        maj = e instanceof RefDejaPrise ? { statut: "ignoree", message: e.message } : { statut: "erreur", message: e instanceof Error ? e.message : String(e) };
      }
    }
    bilan[maj.statut === "cree" ? "crees" : maj.statut === "ignoree" ? "ignorees" : "erreurs"]++;
    const { error } = await supabase.from("import_lignes").update(maj).eq("id", ligne.id);
    if (error) throw new Error(`Compte rendu de la ligne ${ligne.numero} impossible : ${error.message}`);
  }
  await supabase.from("imports").update({ statut: "importe" }).eq("id", imp.id);
  await supabase.rpc("journaliser", {
    p_action: "import_programmes",
    p_objet_type: "import",
    p_objet_id: imp.id,
    p_details: { feuille: imp.parametrage.feuille, ...bilan },
  });
  return bilan;
}
