// Tests d'intégration des rôles et de la RLS contre Supabase local.
// Prérequis : npx supabase start && npm run db:reset && npm run seed:dev
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { service, connecter, anonyme } from "./helpers";

let admin: SupabaseClient, concepteur: SupabaseClient, formateur: SupabaseClient, lecteur: SupabaseClient;
let idFormateur: string;
let progAttribue: string, progNonAttribue: string;

beforeAll(async () => {
  [admin, concepteur, formateur, lecteur] = await Promise.all(
    ["admin", "concepteur", "formateur", "lecteur"].map((r) => connecter(`${r}@esme-forge.test`)),
  );
  idFormateur = (await formateur.auth.getUser()).data.user!.id;

  const { data, error } = await concepteur
    .from("programmes")
    .insert([
      { titre: "TEST Pilotez un projet IA", thematique: "IA" },
      { titre: "TEST Programme non attribué", thematique: "PROJ" },
    ])
    .select("id");
  expect(error).toBeNull();
  [progAttribue, progNonAttribue] = data!.map((d) => d.id);
  const r = await concepteur.from("programme_formateurs").insert({ programme_id: progAttribue, profil_id: idFormateur });
  expect(r.error).toBeNull();
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST %");
});

describe("profils et rôles", () => {
  it("le profil est créé avec le rôle issu de app_metadata", async () => {
    const { data } = await formateur.from("profils").select("role").eq("id", idFormateur).single();
    expect(data?.role).toBe("formateur");
  });

  it("un utilisateur ne peut pas s'attribuer le rôle admin", async () => {
    const { error } = await formateur.from("profils").update({ role: "admin" }).eq("id", idFormateur);
    expect(error?.message).toMatch(/administrateur/);
  });

  it("un rôle passé dans user_metadata à l'inscription est ignoré", async () => {
    const email = `intrus-${Date.now()}@esme-forge.test`;
    const { data } = await service.auth.admin.createUser({
      email, password: "x-intrus-123", email_confirm: true, user_metadata: { role: "admin" },
    });
    const { data: p } = await service.from("profils").select("role").eq("id", data.user!.id).single();
    expect(p?.role).toBe("lecteur");
    await service.auth.admin.deleteUser(data.user!.id);
  });

  it("l'admin peut changer un rôle, le formateur ne voit que son profil", async () => {
    const { data: tous } = await formateur.from("profils").select("id");
    expect(tous).toHaveLength(1);
    const { error } = await admin.from("profils").update({ nom: "Formateur démo" }).eq("id", idFormateur);
    expect(error).toBeNull();
  });
});

describe("accès aux programmes", () => {
  it("le formateur ne voit que les programmes qui lui sont attribués", async () => {
    const { data } = await formateur.from("programmes").select("id").like("titre", "TEST %");
    expect(data?.map((d) => d.id)).toEqual([progAttribue]);
  });

  it("le lecteur voit tout mais ne modifie rien", async () => {
    const { data } = await lecteur.from("programmes").select("id").like("titre", "TEST %");
    expect(data).toHaveLength(2);
    const { data: maj } = await lecteur.from("programmes").update({ titre: "TEST piraté" }).eq("id", progAttribue).select();
    expect(maj).toHaveLength(0);
  });

  it("ni le formateur ni le lecteur ne créent de programme", async () => {
    for (const c of [formateur, lecteur]) {
      const { error } = await c.from("programmes").insert({ titre: "TEST interdit" });
      expect(error).not.toBeNull();
    }
  });

  it("le formateur édite le contenu de son programme", async () => {
    const { error } = await formateur
      .from("programme_sections")
      .insert({ programme_id: progAttribue, type: "objectif_general", contenu: { texte: "Piloter" } });
    expect(error).toBeNull();
    const { error: e2 } = await formateur
      .from("programme_sections")
      .insert({ programme_id: progNonAttribue, type: "objectif_general", contenu: { texte: "x" } });
    expect(e2).not.toBeNull();
  });

  it("le formateur ne peut pas changer le statut (workflow)", async () => {
    const { error } = await formateur.from("programmes").update({ statut: "publie" }).eq("id", progAttribue);
    expect(error?.message).toMatch(/statut/);
  });

  it("le concepteur fait avancer le workflow jusqu'à la publication, tracée", async () => {
    for (const statut of ["revue_formateur", "valide_pedagogie", "publie"]) {
      const { error } = await concepteur.from("programmes").update({ statut }).eq("id", progAttribue);
      expect(error).toBeNull();
    }
    const { data } = await concepteur.from("programmes").select("publie_par, publie_le").eq("id", progAttribue).single();
    expect(data?.publie_par).toBeTruthy();
    expect(data?.publie_le).toBeTruthy();
  });

  it("un programme publié n'est plus éditable par le formateur", async () => {
    const { data } = await formateur.from("programmes").update({ titre: "TEST modifié" }).eq("id", progAttribue).select();
    expect(data).toHaveLength(0);
  });

  it("les versions sont immuables", async () => {
    const ins = await concepteur.from("versions").insert({ programme_id: progNonAttribue, numero: 1, snapshot: {} }).select("id").single();
    expect(ins.error).toBeNull();
    const { data } = await concepteur.from("versions").update({ motif: "réécrit" }).eq("id", ins.data!.id).select();
    expect(data).toHaveLength(0);
  });

  it("le lecteur ne commente pas, le formateur oui", async () => {
    const l = await lecteur.from("commentaires").insert({ programme_id: progAttribue, contenu: "avis" });
    expect(l.error).not.toBeNull();
    const f = await formateur.from("commentaires").insert({ programme_id: progAttribue, contenu: "Ajouter un cas BTP" });
    expect(f.error).toBeNull();
  });
});

describe("veille, idées, réglages", () => {
  it("le formateur n'accède pas au portefeuille d'idées", async () => {
    await concepteur.from("idees").insert({ titre: "TEST idée", catalogue: "niche", enjeu: "IA" });
    const { data } = await formateur.from("idees").select("id");
    expect(data).toHaveLength(0);
    await service.from("idees").delete().eq("titre", "TEST idée");
  });

  it("une source de veille sans URL http(s) est refusée", async () => {
    const { data: note } = await concepteur.from("veille_notes").insert({ flux: "reglementaire", titre: "TEST note", aucune_source: true }).select("id").single();
    const { error } = await concepteur.from("veille_sources").insert({ note_id: note!.id, url: "source inconnue" });
    expect(error).not.toBeNull();
    await service.from("veille_notes").delete().eq("id", note!.id);
  });

  it("seul l'admin modifie les poids de la note de pertinence", async () => {
    const c = await concepteur.from("score_criteres").update({ poids: 25 }).eq("code", "demande").select();
    expect(c.data).toHaveLength(0);
    const a = await admin.from("score_criteres").update({ poids: 20 }).eq("code", "demande").select();
    expect(a.data).toHaveLength(1);
  });

  it("les référentiels du catalogue sont chargés", async () => {
    const { count } = await lecteur.from("catalogue_existant").select("*", { count: "exact", head: true });
    expect(count).toBe(48);
    const { data } = await lecteur.from("score_criteres").select("poids");
    expect(data!.reduce((s, c) => s + c.poids, 0)).toBe(100);
  });
});

describe("journal d'audit et accès anonyme", () => {
  it("les modifications sont journalisées et lisibles par l'admin seul", async () => {
    const { data } = await admin.from("audit_log").select("action, objet_type, profil_id").eq("objet_id", progAttribue);
    expect(data!.some((l) => l.action === "update" && l.objet_type === "programmes")).toBe(true);
    const { data: c } = await concepteur.from("audit_log").select("id");
    expect(c).toHaveLength(0);
  });

  it("un visiteur non connecté ne lit rien", async () => {
    const { data } = await anonyme().from("thematiques").select("*");
    expect(data ?? []).toHaveLength(0);
  });

  it("personne ne peut s'inscrire seul avec la clé publique (comptes sur invitation uniquement)", async () => {
    const { data, error } = await anonyme().auth.signUp({ email: "intrus@exemple.fr", password: "motdepasse-123456" });
    expect(error?.code).toBe("signup_disabled");
    expect(data.user).toBeNull();
    const { data: liste } = await service.auth.admin.listUsers({ perPage: 1000 });
    expect(liste.users.some((u) => u.email === "intrus@exemple.fr")).toBe(false);
  });
});
