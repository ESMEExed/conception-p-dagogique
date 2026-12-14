"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { enregistrerEnTete, enregistrerSection, estSection, peutEditer, restaurerVersion } from "@/lib/edition";
import { depuisTexte, ErreurSection, versTexte } from "@/lib/fiche/texte";
import { chargerFiche, modeles } from "@/lib/programmes";
import { ACTIONS_IA, reecrireSection, type ActionIA } from "@/lib/ia/reecrire-section";
import { messageErreurIA } from "@/lib/ia/client";
import { ROLES_EQUIPE } from "@/lib/roles";

export type Etat = { ok?: string; erreur?: string };
export type EtatProposition = Etat & {
  proposition?: { id: string; action: string; avant: string; apres: string; explication: string };
};

const rafraichir = (id: string) => {
  revalidatePath(`/programmes/${id}`);
  revalidatePath(`/programmes/${id}/editer`);
  revalidatePath(`/programmes/${id}/versions`);
};
const texte = (f: FormData, k: string) => String(f.get(k) ?? "");

/** Enregistre une section éditée en texte (éventuellement à partir d'une proposition IA retouchée). */
export async function sauverSection(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin", "concepteur", "formateur");
  const id = texte(form, "programme_id");
  const type = texte(form, "type");
  if (!estSection(type)) return { erreur: "Section inconnue." };
  let valeur: unknown;
  try {
    valeur = depuisTexte(type, texte(form, "texte"));
  } catch (e) {
    if (e instanceof ErreurSection) return { erreur: e.message };
    throw e;
  }
  const supabase = await supabaseServeur();
  const propositionId = texte(form, "proposition_id");
  const r = await enregistrerSection(
    supabase,
    id,
    type,
    valeur,
    propositionId ? "Proposition IA retouchée puis acceptée" : texte(form, "motif") || "Modification manuelle",
    texte(form, "maj") || undefined,
  );
  if (r.erreur) return { erreur: r.erreur };
  if (propositionId) await supabase.from("ia_propositions").update({ statut: "modifie" }).eq("id", propositionId);
  rafraichir(id);
  return { ok: `Enregistré (version ${r.version}).` };
}

export async function sauverEnTete(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin", "concepteur", "formateur");
  const id = texte(form, "programme_id");
  const r = await enregistrerEnTete(await supabaseServeur(), id, {
    titre: texte(form, "titre"),
    duree_jours: Number(texte(form, "duree_jours")),
    modalite: texte(form, "modalite"),
    catalogue: texte(form, "catalogue") === "niche" ? "niche" : "socle",
    dispositifs: form.getAll("dispositifs").map(String) as never,
  });
  if (r.erreur) return { erreur: r.erreur };
  rafraichir(id);
  return { ok: `En-tête enregistré (version ${r.version}).` };
}

/** Demande à Claude une réécriture de section ; elle est enregistrée comme proposition, pas appliquée. */
export async function proposerReecriture(_: EtatProposition, form: FormData): Promise<EtatProposition> {
  await exigerRole("admin", "concepteur", "formateur");
  const id = texte(form, "programme_id");
  const type = texte(form, "type");
  const action = texte(form, "action") as ActionIA;
  const consigne = texte(form, "consigne").trim().slice(0, 1000);
  if (!estSection(type) || !(action in ACTIONS_IA)) return { erreur: "Demande invalide." };
  if (action === "libre" && consigne.length < 5) return { erreur: "Précisez la consigne." };

  const supabase = await supabaseServeur();
  if (!(await peutEditer(supabase, id))) return { erreur: "Vous ne pouvez pas modifier ce programme dans son état actuel." };
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche || !p.sections[type]) return { erreur: "Programme introuvable." };

  try {
    const m = await modeles(supabase);
    const r = await reecrireSection(p.fiche, type, action, consigne, m.courant);
    const { data, error } = await supabase
      .from("ia_propositions")
      .insert({
        section_id: p.sections[type].id,
        action,
        consigne,
        avant: { valeur: p.fiche[type] },
        apres: { valeur: r.valeur, explication: r.explication, modele: r.modele },
      })
      .select("id")
      .single();
    if (error) return { erreur: error.message };
    await supabase.rpc("journaliser", {
      p_action: "proposition_ia",
      p_objet_type: "programme",
      p_objet_id: id,
      p_details: { section: type, action, modele: r.modele },
    });
    rafraichir(id);
    return {
      proposition: {
        id: data.id,
        action,
        avant: versTexte(type, p.fiche[type]),
        apres: versTexte(type, r.valeur),
        explication: r.explication,
      },
    };
  } catch (e) {
    console.error("Réécriture IA :", e);
    return { erreur: messageErreurIA(e) };
  }
}

/** Accepte ou refuse une proposition IA. Accepter applique la valeur proposée et crée une version. */
export async function deciderProposition(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin", "concepteur", "formateur");
  const supabase = await supabaseServeur();
  const propositionId = texte(form, "proposition_id");
  const decision = texte(form, "decision");
  const { data: prop } = await supabase
    .from("ia_propositions")
    .select("id, action, statut, apres, programme_sections(programme_id, type)")
    .eq("id", propositionId)
    .maybeSingle();
  if (!prop || prop.statut !== "propose") return { erreur: "Proposition introuvable ou déjà traitée." };
  const section = prop.programme_sections as unknown as { programme_id: string; type: string };

  if (decision === "accepte") {
    if (!estSection(section.type)) return { erreur: "Section inconnue." };
    const r = await enregistrerSection(
      supabase,
      section.programme_id,
      section.type,
      (prop.apres as { valeur: unknown }).valeur,
      `Proposition IA acceptée (${prop.action})`,
    );
    if (r.erreur) return { erreur: r.erreur };
  }
  const { error } = await supabase
    .from("ia_propositions")
    .update({ statut: decision === "accepte" ? "accepte" : "refuse" })
    .eq("id", propositionId);
  if (error) return { erreur: error.message };
  rafraichir(section.programme_id);
  return { ok: decision === "accepte" ? "Proposition appliquée." : "Proposition refusée." };
}

export async function commenter(_: Etat, form: FormData): Promise<Etat> {
  const profil = await exigerRole("admin", "concepteur", "formateur");
  const id = texte(form, "programme_id");
  const contenu = texte(form, "contenu").trim();
  if (!contenu) return { erreur: "Le commentaire est vide." };
  const { error } = await (await supabaseServeur()).from("commentaires").insert({
    programme_id: id,
    section_id: texte(form, "section_id") || null,
    parent_id: texte(form, "parent_id") || null,
    contenu: contenu.slice(0, 4000),
    auteur: profil.id,
  });
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: "Commentaire ajouté." };
}

export async function basculerResolu(form: FormData): Promise<void> {
  await exigerRole("admin", "concepteur", "formateur");
  const supabase = await supabaseServeur();
  await supabase.from("commentaires").update({ resolu: texte(form, "resolu") === "1" }).eq("id", texte(form, "commentaire_id"));
  rafraichir(texte(form, "programme_id"));
}

const STATUTS = ["brouillon", "revue_formateur", "valide_pedagogie", "publie"] as const;

export async function changerStatut(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole(...ROLES_EQUIPE);
  const id = texte(form, "programme_id");
  const statut = texte(form, "statut");
  if (!(STATUTS as readonly string[]).includes(statut)) return { erreur: "Statut inconnu." };
  const { error } = await (await supabaseServeur()).from("programmes").update({ statut }).eq("id", id);
  if (error) return { erreur: error.message };
  rafraichir(id);
  revalidatePath("/programmes");
  return { ok: "Statut mis à jour." };
}

export async function attribuerFormateur(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole(...ROLES_EQUIPE);
  const id = texte(form, "programme_id");
  const profilId = texte(form, "profil_id");
  const supabase = await supabaseServeur();
  const { error } =
    texte(form, "retirer") === "1"
      ? await supabase.from("programme_formateurs").delete().eq("programme_id", id).eq("profil_id", profilId)
      : await supabase.from("programme_formateurs").upsert({ programme_id: id, profil_id: profilId });
  if (error) return { erreur: error.message };
  rafraichir(id);
  return { ok: "Attribution mise à jour." };
}

export async function restaurer(_: Etat, form: FormData): Promise<Etat> {
  await exigerRole("admin", "concepteur", "formateur");
  const id = texte(form, "programme_id");
  const r = await restaurerVersion(await supabaseServeur(), id, Number(texte(form, "numero")));
  if (r.erreur) return { erreur: r.erreur };
  rafraichir(id);
  return { ok: `Version restaurée (nouvelle version ${r.version}).` };
}
