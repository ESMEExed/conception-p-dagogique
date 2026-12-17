// Codification ESME contre la base locale (RLS de l'utilisateur).
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerProgramme, RefDejaPrise } from "@/lib/programmes";
import type { Fiche } from "@/lib/fiche/schema";
import { connecter, service } from "./helpers";

// Base propre à ce test, pour une numérotation prévisible (préfixe d'une vraie thématique)
const BASE = "IA 987";
let concepteur: SupabaseClient, formateur: SupabaseClient;
let auteur: string;

const fiche = (titre: string): Fiche => ({
  titre, thematique: "IA", duree_jours: 1, modalite: "Présentiel", catalogue: "socle", dispositifs: ["intra"],
  public_cible: "", objectif_general: "", objectifs: [], prerequis: "", methodes: "", programme: [], les_plus: [], note_conception: "",
} as unknown as Fiche);

async function nettoyer() {
  await service.from("programmes").delete().like("titre", "TEST Code%");
  await service.from("codes_esme").delete().like("code", `${BASE}X%`);
  await service.from("codes_esme").delete().like("code", "IA 986X%");
}

beforeAll(async () => {
  [concepteur, formateur] = await Promise.all([connecter("concepteur@esme-forge.test"), connecter("formateur@esme-forge.test")]);
  auteur = (await concepteur.auth.getUser()).data.user!.id;
  await nettoyer();
});
afterAll(nettoyer);

const ref = async (id: string) => (await service.from("programmes").select("ref, code_base, code_base_a_valider").eq("id", id).single()).data!;

describe("codification ESME", () => {
  it("une nouvelle formation reçoit code de base + X + numéro, séquentiel par base", async () => {
    const a = await creerProgramme(concepteur, fiche("TEST Code A"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    const b = await creerProgramme(concepteur, fiche("TEST Code B"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    expect(await ref(a)).toEqual({ ref: `${BASE}X1`, code_base: BASE, code_base_a_valider: false });
    expect((await ref(b)).ref).toBe(`${BASE}X2`);
  });

  it("sans code de base : la formation du catalogue la plus proche est proposée, à valider", async () => {
    const id = await creerProgramme(concepteur, fiche("TEST Code Maîtriser l'ingénierie du prompt"), { auteur, origine: "libre", motif: "test" });
    const r = await ref(id);
    expect(r.ref).toMatch(/^IA \d{3}X\d+$/);
    expect(r.code_base_a_valider).toBe(true);
    const { error } = await concepteur.rpc("valider_code_base", { p_programme: id });
    expect(error).toBeNull();
    expect((await ref(id)).code_base_a_valider).toBe(false);
  });

  it("des attributions simultanées n'obtiennent jamais le même code", async () => {
    const ids = await Promise.all(
      Array.from({ length: 6 }, (_, i) => creerProgramme(concepteur, fiche(`TEST Code parallèle ${i}`), { auteur, origine: "libre", motif: "test", codeBase: "IA 986" })),
    );
    const refs = (await Promise.all(ids.map(ref))).map((r) => r.ref);
    expect(new Set(refs).size).toBe(6);
    expect(refs.sort()).toEqual(["IA 986X1", "IA 986X2", "IA 986X3", "IA 986X4", "IA 986X5", "IA 986X6"]);
  });

  it("un code n'est jamais réutilisé : formation supprimée ou code remplacé", async () => {
    const id = await creerProgramme(concepteur, fiche("TEST Code supprimée"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    const code = (await ref(id)).ref!;
    await service.from("programmes").delete().eq("id", id);
    const { data: reste } = await service.from("codes_esme").select("code, programme_id").eq("code", code).single();
    expect(reste).toEqual({ code, programme_id: null });
    const suivant = await creerProgramme(concepteur, fiche("TEST Code après suppression"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    expect((await ref(suivant)).ref).not.toBe(code);

    // Changement de code de base : nouveau numéro, l'ancien code reste pris, noté abandonné
    const ancien = (await ref(suivant)).ref!;
    const { data: nouveau, error } = await concepteur.rpc("attribuer_code_esme", { p_programme: suivant, p_code_base: "IA 986", p_a_valider: false });
    expect(error).toBeNull();
    expect(nouveau).toMatch(/^IA 986X\d+$/);
    const { data: abandon } = await service.from("codes_esme").select("observation, programme_id").eq("code", ancien).single();
    expect(abandon!.programme_id).toBeNull();
    expect(abandon!.observation).toContain(`Abandonné : remplacé par ${nouveau}`);
  });

  it("les codes notés depuis le Tableau de suivi sont sautés", async () => {
    const { data: n, error } = await concepteur.rpc("noter_codes_tableau", { p_codes: [`${BASE}X40`, `${BASE}X41`], p_observation: "Tableau" });
    expect(error).toBeNull();
    expect(n).toBe(2);
    const id = await creerProgramme(concepteur, fiche("TEST Code après tableau"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    expect((await ref(id)).ref).toBe(`${BASE}X42`);
  });

  it("un code imposé (fiche déjà codée) est conservé et enregistré ; un code déjà pris est refusé", async () => {
    const id = await creerProgramme(concepteur, fiche("TEST Code imposé"), { auteur, origine: "import", motif: "test", ref: `${BASE}X40` });
    expect(await ref(id)).toMatchObject({ ref: `${BASE}X40`, code_base: BASE });
    const { data: lien } = await service.from("codes_esme").select("programme_id").eq("code", `${BASE}X40`).single();
    expect(lien!.programme_id).toBe(id);
    await expect(creerProgramme(concepteur, fiche("TEST Code imposé doublon"), { auteur, origine: "import", motif: "test", ref: `${BASE}X40` })).rejects.toBeInstanceOf(RefDejaPrise);
    const { count } = await service.from("programmes").select("*", { count: "exact", head: true }).eq("titre", "TEST Code imposé doublon");
    expect(count).toBe(0);
  });

  it("une formation publiée garde sa référence", async () => {
    const id = await creerProgramme(concepteur, fiche("TEST Code publiée"), { auteur, origine: "libre", motif: "test", codeBase: BASE });
    await service.from("programmes").update({ statut: "publie" }).eq("id", id);
    const avant = (await ref(id)).ref;
    const { error } = await concepteur.rpc("attribuer_code_esme", { p_programme: id, p_code_base: BASE, p_a_valider: false });
    expect(error?.message).toMatch(/publiée/);
    const { error: e2 } = await service.from("programmes").update({ ref: "IA 999" }).eq("id", id);
    expect(e2?.message).toMatch(/publiée/);
    expect((await ref(id)).ref).toBe(avant);
  });

  it("un formateur n'attribue pas de code et ne note pas de codes", async () => {
    const { data: p } = await service.from("programmes").select("id").eq("titre", "TEST Code A").single();
    const { error } = await formateur.rpc("attribuer_code_esme", { p_programme: p!.id, p_code_base: BASE, p_a_valider: false });
    expect(error?.code).toBe("42501");
    const { error: e2 } = await formateur.rpc("noter_codes_tableau", { p_codes: [`${BASE}X90`] });
    expect(e2?.code).toBe("42501");
    // Lecture du registre réservée à l'équipe et aux lecteurs
    const { data } = await formateur.from("codes_esme").select("code").like("code", `${BASE}X%`);
    expect(data).toEqual([]);
  });
});
