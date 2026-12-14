// Étape 3 : versions atomiques, droits d'édition selon le statut, commentaires et propositions IA.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { versSections } from "@/lib/fiche/schema";
import { connecter, service } from "./helpers";

let concepteur: SupabaseClient, formateur: SupabaseClient, lecteur: SupabaseClient;
let prog: string;
let sectionObjectifs: string;

beforeAll(async () => {
  [concepteur, formateur, lecteur] = await Promise.all(
    ["concepteur", "formateur", "lecteur"].map((r) => connecter(`${r}@esme-forge.test`)),
  );
  const idFormateur = (await formateur.auth.getUser()).data.user!.id;
  const { data, error } = await concepteur
    .from("programmes")
    .insert({ titre: "TEST Versions", thematique: "IA", version_courante: 1 })
    .select("id")
    .single();
  expect(error).toBeNull();
  prog = data!.id;
  const s = await concepteur
    .from("programme_sections")
    .insert(versSections(FICHE_IA_300).map((x) => ({ ...x, programme_id: prog })))
    .select("id, type");
  expect(s.error).toBeNull();
  sectionObjectifs = s.data!.find((x) => x.type === "objectifs")!.id;
  await concepteur.from("versions").insert({ programme_id: prog, numero: 1, snapshot: FICHE_IA_300, motif: "TEST" });
  await concepteur.from("programme_formateurs").insert({ programme_id: prog, profil_id: idFormateur });
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST %");
});

describe("versions", () => {
  it("numérote sans doublon des enregistrements simultanés", async () => {
    const appels = await Promise.all(
      [concepteur, formateur, concepteur, formateur].map((c, i) =>
        c.rpc("nouvelle_version", { p_programme: prog, p_snapshot: FICHE_IA_300, p_motif: `TEST ${i}` }),
      ),
    );
    appels.forEach((a) => expect(a.error).toBeNull());
    expect(appels.map((a) => a.data as number).sort()).toEqual([2, 3, 4, 5]);
    const { data } = await concepteur.from("programmes").select("version_courante").eq("id", prog).single();
    expect(data?.version_courante).toBe(5);
  });

  it("un lecteur ne peut pas créer de version", async () => {
    const r = await lecteur.rpc("nouvelle_version", { p_programme: prog, p_snapshot: FICHE_IA_300, p_motif: "TEST" });
    expect(r.error).not.toBeNull();
  });

  it("l'historique est immuable", async () => {
    await concepteur.from("versions").update({ motif: "réécrit" }).eq("programme_id", prog).eq("numero", 1);
    await concepteur.from("versions").delete().eq("programme_id", prog).eq("numero", 1);
    const { data } = await service.from("versions").select("motif").eq("programme_id", prog).eq("numero", 1).single();
    expect(data?.motif).toBe("TEST");
  });
});

describe("édition par le formateur selon le statut", () => {
  it("le formateur attribué édite une section tant que le programme est en revue", async () => {
    await concepteur.from("programmes").update({ statut: "revue_formateur" }).eq("id", prog);
    const { data, error } = await formateur
      .from("programme_sections")
      .update({ contenu: { valeur: ["Objectif modifié par le formateur."] } })
      .eq("id", sectionObjectifs)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("le formateur ne peut pas valider lui-même le programme", async () => {
    const { error } = await formateur.from("programmes").update({ statut: "valide_pedagogie" }).eq("id", prog);
    expect(error).not.toBeNull();
  });

  it("une fois validé, le formateur ne peut plus éditer ni versionner", async () => {
    await concepteur.from("programmes").update({ statut: "valide_pedagogie" }).eq("id", prog);
    const { data } = await formateur
      .from("programme_sections")
      .update({ contenu: { valeur: ["Tentative après validation."] } })
      .eq("id", sectionObjectifs)
      .select("id");
    expect(data ?? []).toHaveLength(0);
    const v = await formateur.rpc("nouvelle_version", { p_programme: prog, p_snapshot: FICHE_IA_300, p_motif: "TEST" });
    expect(v.error).not.toBeNull();
    const { data: peut } = await formateur.rpc("peut_editer_programme", { p_programme: prog });
    expect(peut).toBe(false);
  });

  it("mais il peut toujours commenter", async () => {
    const { error } = await formateur
      .from("commentaires")
      .insert({ programme_id: prog, section_id: sectionObjectifs, contenu: "TEST remarque après validation" });
    expect(error).toBeNull();
  });
});

describe("commentaires et propositions IA", () => {
  it("un lecteur ne peut pas commenter", async () => {
    const { error } = await lecteur.from("commentaires").insert({ programme_id: prog, contenu: "TEST lecteur" });
    expect(error).not.toBeNull();
  });

  it("personne ne commente au nom d'un autre", async () => {
    const idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
    const { error } = await formateur
      .from("commentaires")
      .insert({ programme_id: prog, contenu: "TEST usurpation", auteur: idConcepteur });
    expect(error).not.toBeNull();
  });

  it("une proposition IA n'est créée que par qui peut éditer", async () => {
    const ligne = { section_id: sectionObjectifs, action: "reformuler", avant: { valeur: [] }, apres: { valeur: [] } };
    const parFormateur = await formateur.from("ia_propositions").insert(ligne);
    expect(parFormateur.error).not.toBeNull(); // programme validé
    const parConcepteur = await concepteur.from("ia_propositions").insert(ligne);
    expect(parConcepteur.error).toBeNull();
  });
});
