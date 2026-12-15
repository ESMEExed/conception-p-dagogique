"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { messageErreurIA } from "@/lib/ia/client";
import { genererIdees } from "@/lib/ia/generer-idees";
import { contexteCatalogue, creerProgramme, modeles } from "@/lib/programmes";
import { changerStatut, chargerIdee, criteres, IdeeInvalide, notesVeilleRecentes, sauverIdee, type NoteCritere } from "@/lib/idees/idees";
import { traiterIdeesGenerees } from "@/lib/idees/generation";
import { DISPOSITIFS, ENJEUX, STATUTS_IDEE, type Dispositif, type StatutIdee } from "@/lib/idees/referentiel";
import type { IdeeSaisie } from "@/lib/idees/regles";
import type { Fiche } from "@/lib/fiche/schema";

export type EtatIdee = { erreur?: string };

const texte = (form: FormData, cle: string) => String(form.get(cle) ?? "").trim();
const lignes = (v: string) => v.split(/\r?\n/).map((l) => l.replace(/^[-•·*]\s*/, "").trim()).filter(Boolean);

/** Lecture du formulaire d'idée (création et modification). */
function lireFormulaire(form: FormData, poids: Map<string, number>): { saisie: IdeeSaisie; scores: NoteCritere[] } {
  const catalogue = texte(form, "catalogue");
  const codes = new Set<string>(DISPOSITIFS.map(([c]) => c));
  const args = [0, 1, 2, 3, 4]
    .map((i) => ({ texte: texte(form, `argument_${i}`), note_ids: form.getAll(`argument_${i}_notes`).map(String).filter(Boolean) }))
    .filter((a) => a.texte);
  const scores = [...poids.keys()].map((code) => {
    const brut = texte(form, `note_${code}`).replace(",", ".");
    return { critere: code, note: brut === "" ? 0 : Number(brut), justification: texte(form, `justification_${code}`) };
  });
  for (const s of scores) {
    if (!Number.isFinite(s.note) || s.note < 0 || s.note > poids.get(s.critere)!) {
      throw new IdeeInvalide(`La note du critère « ${s.critere} » doit être comprise entre 0 et ${poids.get(s.critere)}.`);
    }
  }
  return {
    saisie: {
      titre: texte(form, "titre"),
      description: texte(form, "description"),
      objectif: texte(form, "objectif"),
      enjeu: texte(form, "enjeu"),
      secteur: texte(form, "secteur"),
      thematique: texte(form, "thematique") || null,
      catalogue: catalogue === "socle" || catalogue === "niche" ? catalogue : null,
      public_cible: texte(form, "public_cible"),
      dispositifs: form.getAll("dispositifs").map(String).filter((d): d is Dispositif => codes.has(d)),
      duree_indicative: texte(form, "duree_indicative"),
      arguments: args,
      risques: lignes(texte(form, "risques")),
      plateau: form.get("plateau") === "on",
    },
    scores,
  };
}

export async function enregistrerIdee(id: string | null, _: EtatIdee, form: FormData): Promise<EtatIdee> {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  let nouvelId: string;
  try {
    const crit = await criteres(supabase);
    const { saisie, scores } = lireFormulaire(form, new Map(crit.map((c) => [c.code, c.poids])));
    const avant = id ? await chargerIdee(supabase, id) : null;
    // Une idée rejetée pour thématique exclue est réexaminée à chaque modification ;
    // les autres gardent leur statut (et leur motif de rejet manuel)
    const exclueAvant = Boolean(avant?.motif_rejet?.startsWith("Thématique hors périmètre"));
    const r = await sauverIdee(supabase, saisie, scores, {
      id,
      origine: "libre",
      statut: !avant || exclueAvant ? "proposee" : avant.statut,
      motifRejet: exclueAvant ? null : avant?.motif_rejet,
    });
    nouvelId = r.id;
    await supabase.rpc("journaliser", {
      p_action: id ? "modification_idee" : "creation_idee",
      p_objet_type: "idee",
      p_objet_id: r.id,
      p_details: { exclusion: r.exclusion, alerte_plateau: r.alerte_plateau },
    });
  } catch (e) {
    if (e instanceof IdeeInvalide) return { erreur: e.message };
    console.error("Enregistrement d'idée :", e);
    return { erreur: e instanceof Error ? e.message : "Enregistrement impossible." };
  }
  revalidatePath("/idees");
  revalidatePath("/cartographie");
  redirect(`/idees/${nouvelId}`);
}

export async function changerStatutIdee(id: string, _: EtatIdee, form: FormData): Promise<EtatIdee> {
  await exigerRole("admin", "concepteur");
  const statut = texte(form, "statut") as StatutIdee;
  if (!(statut in STATUTS_IDEE) || statut === "developpee") return { erreur: "Statut inconnu." };
  const supabase = await supabaseServeur();
  try {
    await changerStatut(supabase, id, statut, texte(form, "motif") || null);
    await supabase.rpc("journaliser", { p_action: "statut_idee", p_objet_type: "idee", p_objet_id: id, p_details: { statut } });
  } catch (e) {
    return { erreur: e instanceof Error ? e.message : "Changement impossible." };
  }
  revalidatePath(`/idees/${id}`);
  revalidatePath("/idees");
  return {};
}

export async function supprimerIdee(id: string) {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { error } = await supabase.from("idees").delete().eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.rpc("journaliser", { p_action: "suppression_idee", p_objet_type: "idee", p_objet_id: id, p_details: {} });
  revalidatePath("/idees");
  revalidatePath("/cartographie");
  redirect("/idees");
}

/**
 * « Développer en programme » sans IA : crée un brouillon de fiche reprenant l'idée
 * (titre, thématique, catalogue, public, dispositifs, description en note de conception),
 * à compléter dans l'éditeur. Avec la clé API, la page Nouveau programme conçoit la fiche complète.
 */
export async function developperEnBrouillon(id: string) {
  const profil = await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const idee = await chargerIdee(supabase, id);
  if (!idee) throw new Error("Idée introuvable.");
  if (idee.statut === "rejetee") throw new Error("Une idée rejetée ne peut pas être développée.");
  if (idee.programme) redirect(`/programmes/${idee.programme.id}`);
  if (!idee.thematique) throw new Error("Choisissez d’abord une thématique pour cette idée.");

  const jours = Number(idee.duree_indicative.replace(",", ".").match(/\d+(\.\d+)?/)?.[0] ?? 1);
  const fiche: Fiche = {
    titre: idee.titre,
    thematique: idee.thematique,
    duree_jours: /demi|½/i.test(idee.duree_indicative) ? 0.5 : Math.max(0.5, Math.min(jours, 30)),
    modalite: "Présentiel",
    catalogue: idee.catalogue,
    dispositifs: idee.dispositifs,
    public_cible: idee.public_cible,
    objectif_general: idee.objectif,
    objectifs: [],
    prerequis: [],
    methodes: [],
    programme: [],
    les_plus: [],
    plateau_technique: { necessaire: idee.alerte_plateau, mention: idee.alerte_plateau ? "Via partenaire / site employeur (à confirmer)." : "" },
    note_conception: [
      `Issue de l’idée « ${idee.titre} » (note ${idee.score_total ?? "—"}/100, enjeu : ${idee.enjeu}).`,
      idee.description,
      idee.arguments.length ? `Arguments : ${idee.arguments.map((a) => a.texte).join(" ; ")}` : "",
      idee.risques.length ? `Risques : ${idee.risques.join(" ; ")}` : "",
    ].filter(Boolean).join("\n"),
  };
  const programmeId = await creerProgramme(supabase, fiche, { auteur: profil.id, origine: "libre", motif: "Développée depuis une idée" });
  await supabase.from("programmes").update({ idee_id: id }).eq("id", programmeId);
  await supabase.from("idees").update({ statut: "developpee", motif_rejet: null }).eq("id", id);
  await supabase.rpc("journaliser", { p_action: "developpement_idee", p_objet_type: "idee", p_objet_id: id, p_details: { programme: programmeId } });
  revalidatePath("/idees");
  redirect(`/programmes/${programmeId}/editer`);
}

export type EtatGeneration = { erreur?: string; notes?: string };

/** Génère et enregistre des idées notées à partir de notes (terrain et/ou veille). */
export async function genererDesIdees(_: EtatGeneration, form: FormData): Promise<EtatGeneration> {
  await exigerRole("admin", "concepteur");
  const notesTerrain = texte(form, "notes").slice(0, 12000);
  const noteIds = form.getAll("veille").map(String).filter(Boolean).slice(0, 20);
  const nombre = Math.min(Math.max(Number(form.get("nombre")) || 3, 1), 5);
  const enjeu = texte(form, "enjeu");
  const catalogue = texte(form, "catalogue");
  if (notesTerrain.length < 20 && !noteIds.length) {
    return { erreur: "Collez des notes (20 caractères minimum) ou cochez au moins une note de veille.", notes: notesTerrain };
  }

  const supabase = await supabaseServeur();
  let crees = 0;
  let rejetees = 0;
  try {
    const [ctx, m, crit, veille] = await Promise.all([contexteCatalogue(supabase), modeles(supabase), criteres(supabase), notesVeilleRecentes(supabase, 200)]);
    const choisies = veille.filter((n) => noteIds.includes(n.id));
    const reperes = new Map(choisies.map((n, i) => [`N${i + 1}`, n.id]));
    const resultat = await genererIdees(
      {
        nombre,
        notesTerrain,
        notesVeille: choisies.map((n, i) => ({ repere: `N${i + 1}`, titre: n.titre, resume: n.resume, sources: n.sources.map((s) => (s.fait ? `${s.fait} (${s.url})` : s.url)) })),
        enjeu: (ENJEUX as readonly string[]).includes(enjeu) ? enjeu : undefined,
        catalogue: catalogue === "socle" || catalogue === "niche" ? catalogue : undefined,
      },
      ctx,
      crit,
      m.conception,
    );
    const proposees = traiterIdeesGenerees(resultat.sortie, { reperes, criteres: crit, thematiques: ctx.thematiques.map((t) => t.code) });
    for (const p of proposees) {
      if (p.verdict.erreurs.length) continue; // sortie inexploitable (ne devrait pas arriver avec la sortie structurée)
      const r = await sauverIdee(supabase, p.saisie, p.scores, {
        origine: choisies.length ? "veille" : "libre",
        modele: resultat.modele,
        notesSource: notesTerrain,
        noteIds: p.noteIds,
      });
      crees++;
      if (r.exclusion) rejetees++;
    }
    await supabase.rpc("journaliser", {
      p_action: "generation_idees",
      p_objet_type: "idee",
      p_objet_id: null,
      p_details: { modele: resultat.modele, usage: resultat.usage, crees, rejetees, notes_veille: choisies.length },
    });
  } catch (e) {
    console.error("Génération d'idées :", e);
    return { erreur: messageErreurIA(e), notes: notesTerrain };
  }
  revalidatePath("/idees");
  revalidatePath("/cartographie");
  redirect(`/idees?generees=${crees}&rejetees=${rejetees}`);
}
