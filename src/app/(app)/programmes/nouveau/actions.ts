"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import * as z from "zod/v4";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { genererFiche } from "@/lib/ia/generer-fiche";
import { messageErreurIA } from "@/lib/ia/client";
import { contexteCatalogue, enregistrerNouvelleFiche, modeles } from "@/lib/programmes";

export type Etat = { erreur?: string; idee?: string };

const Demande = z.object({
  idee: z.string().trim().min(15, "Décrivez l’idée en une ou deux phrases (15 caractères minimum).").max(4000),
  thematique: z.string().optional(),
  duree_jours: z.coerce.number().refine((n) => [0.5, 1, 2, 3, 4, 5].includes(n)).optional(),
  modalite: z.string().max(60).optional(),
  catalogue: z.enum(["socle", "niche"]).optional(),
  public: z.string().max(300).optional(),
  type: z.enum(["inter", "intra"]).default("inter"),
  titre: z.string().trim().max(160).optional(),
});

const vide = (v: FormDataEntryValue | null) => (v === null || v === "" ? undefined : String(v));

export async function genererProgramme(_: Etat, form: FormData): Promise<Etat> {
  const profil = await exigerRole("admin", "concepteur");
  const brut = {
    idee: String(form.get("idee") ?? ""),
    thematique: vide(form.get("thematique")),
    duree_jours: vide(form.get("duree_jours")),
    modalite: vide(form.get("modalite")),
    catalogue: vide(form.get("catalogue")),
    public: vide(form.get("public")),
    type: vide(form.get("type")),
    titre: vide(form.get("titre")),
  };
  const lu = Demande.safeParse(brut);
  if (!lu.success) return { erreur: lu.error.issues[0].message, idee: brut.idee };
  const demande = lu.data;

  const supabase = await supabaseServeur();
  let id: string;
  try {
    const [ctx, m] = await Promise.all([contexteCatalogue(supabase), modeles(supabase)]);
    const { type, titre, ...demandeIA } = demande;
    const resultat = await genererFiche({ ...demandeIA, idee: titre ? `Intitulé imposé : « ${titre} ».\n${demande.idee}` : demande.idee }, ctx, m.conception);
    // Choix de l'utilisatrice : intitulé, inter ou intra, thématique
    const fiche = {
      ...resultat.fiche,
      ...(titre && { titre }),
      ...(demande.thematique && { thematique: demande.thematique }),
      dispositifs: [type, ...resultat.fiche.dispositifs.filter((d) => d !== "inter" && d !== "intra")],
    };
    if (!ctx.thematiques.some((t) => t.code === fiche.thematique)) {
      return { erreur: `Thématique inconnue proposée par le modèle : ${fiche.thematique}.`, idee: brut.idee };
    }
    const { idee, ...contraintes } = demande;
    id = await enregistrerNouvelleFiche(
      supabase,
      fiche,
      { idee, contraintes, modele: resultat.modele, alertes: resultat.alertes, usage: resultat.usage },
      profil.id,
    );
    // Développée depuis une idée : lien programme ↔ idée et statut de l'idée
    const ideeId = vide(form.get("idee_id"));
    if (ideeId && z.uuid().safeParse(ideeId).success) {
      await supabase.from("programmes").update({ idee_id: ideeId }).eq("id", id);
      await supabase.from("idees").update({ statut: "developpee", motif_rejet: null }).eq("id", ideeId).neq("statut", "rejetee");
    }
    await supabase.rpc("journaliser", {
      p_action: "generation_fiche",
      p_objet_type: "programme",
      p_objet_id: id,
      p_details: { modele: resultat.modele, usage: resultat.usage, alertes: resultat.alertes.length },
    });
  } catch (e) {
    console.error("Génération de fiche :", e);
    return { erreur: messageErreurIA(e), idee: brut.idee };
  }
  revalidatePath("/", "layout");
  redirect(`/programmes/${id}`);
}
