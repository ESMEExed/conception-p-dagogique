// Assistant des apprenants contre la base locale : cours chargé depuis le support prêt, droits
// (équipe seulement, jamais anonyme), quota du jour, lien révoqué, journal.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { anonyme, connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { chargerCoursAssistant } from "@/lib/assistant-apprenant/corpus";
import { empreinteJeton, nouveauJeton } from "@/lib/elearning/apercu";
import type { PartieSupport } from "@/lib/livrables/schemas";

let concepteur: SupabaseClient, lecteur: SupabaseClient;
let programmeId: string;
const TITRE = "TEST ASSISTANT Exploitez l’IA générative";

const PARTIE: PartieSupport = {
  titre: "Les bases du prompt",
  objectifs: ["Rédiger une consigne claire"],
  diapositives: [{ type: "contenu", titre: "Une consigne en 4 parties", points: ["Rôle", "Tâche", "Contexte", "Format"], colonne_droite: [], intitules_colonnes: [], a_retenir: "Le format attendu se précise toujours", duree_minutes: 0, notes: "Montrer deux consignes côte à côte" }],
};

beforeAll(async () => {
  [concepteur, lecteur] = await Promise.all(["concepteur", "lecteur"].map((r) => connecter(`${r}@esme-forge.test`)));
  const auteur = (await concepteur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, { ...FICHE_IA_300, duree_jours: 1, titre: TITRE }, { auteur, origine: "libre", motif: "Test assistant" });
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST ASSISTANT%");
});

async function lien(quota = 150) {
  const jeton = nouveauJeton();
  const { data, error } = await concepteur.from("assistants_apprenants").insert({
    programme_id: programmeId, jeton_hash: empreinteJeton(jeton), titre: TITRE, corpus: "x".repeat(60), expire_le: new Date(Date.now() + 86400_000).toISOString(), quota_jour: quota,
  }).select("id").single();
  expect(error).toBeNull();
  return { jeton, id: data!.id as string, hash: empreinteJeton(jeton) };
}

describe("cours de l’assistant", () => {
  it("refuse tant qu’aucun support n’est prêt ou déposé", async () => {
    const r = await chargerCoursAssistant(concepteur, programmeId);
    expect("erreur" in r && r.erreur).toMatch(/Aucun cours lisible/);
  });

  it("reprend le support prêt, ses notes et les objectifs de la fiche", async () => {
    const { error } = await service.from("programme_livrables").insert({ programme_id: programmeId, type: "support", statut: "pret", plan: [], parties: [PARTIE] });
    expect(error).toBeNull();
    const r = await chargerCoursAssistant(concepteur, programmeId);
    if ("erreur" in r) throw new Error(r.erreur);
    expect(r.titre).toBe(TITRE);
    expect(r.source).toMatch(/rédigé dans Forge/);
    expect(r.corpus).toContain("Une consigne en 4 parties");
    expect(r.corpus).toContain("Montrer deux consignes côte à côte");
    expect(r.corpus).toContain(FICHE_IA_300.objectifs[0]);
  });
});

describe("liens et droits", () => {
  it("l’équipe crée un lien ; le lecteur et l’anonyme ne voient ni ne créent rien", async () => {
    const l = await lien();
    const { data: vus } = await lecteur.from("assistants_apprenants").select("id").eq("id", l.id);
    expect(vus).toEqual([]);
    const { data: anon } = await anonyme().from("assistants_apprenants").select("corpus").eq("id", l.id);
    expect(anon ?? []).toEqual([]);
    const { error } = await lecteur.from("assistants_apprenants").insert({ programme_id: programmeId, jeton_hash: "h".repeat(64), titre: "x", corpus: "x".repeat(60), expire_le: new Date().toISOString() });
    expect(error).not.toBeNull();
  });

  it("le compteur n’est accessible qu’au serveur", async () => {
    const l = await lien();
    const { error } = await anonyme().rpc("consommer_question_assistant", { p_hash: l.hash });
    expect(error).not.toBeNull();
    const { error: e2 } = await concepteur.rpc("consommer_question_assistant", { p_hash: l.hash });
    expect(e2).not.toBeNull();
  });

  it("applique le quota du jour et compte sans enregistrer les questions", async () => {
    const l = await lien(2);
    const r = [];
    for (let i = 0; i < 3; i++) r.push((await service.rpc("consommer_question_assistant", { p_hash: l.hash })).data);
    expect(r).toEqual([true, true, false]);
    const { data } = await service.from("assistants_apprenants").select("questions_jour, questions_total").eq("id", l.id).single();
    expect(data).toEqual({ questions_jour: 2, questions_total: 2 });
  });

  it("un lien révoqué ne répond plus, et la révocation est journalisée", async () => {
    const l = await lien();
    const { error } = await concepteur.from("assistants_apprenants").update({ revoque: true }).eq("id", l.id);
    expect(error).toBeNull();
    expect((await service.rpc("consommer_question_assistant", { p_hash: l.hash })).data).toBe(false);
    const { data: j } = await service.from("audit_log").select("action, details").eq("objet_type", "assistants_apprenants").eq("objet_id", l.id);
    expect(j?.map((x) => x.action).sort()).toEqual(["insert", "update"]);
  });
});
