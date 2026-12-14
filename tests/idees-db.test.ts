// Étape 5 : idées contre la base locale (RLS de l'utilisateur, calcul du total en SQL, pondération).
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { changerStatut, chargerIdee, criteres, listerIdees, sauverIdee, type NoteCritere } from "@/lib/idees/idees";
import type { IdeeSaisie } from "@/lib/idees/regles";
import { connecter, service } from "./helpers";

let admin: SupabaseClient, concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
let noteId: string;
let poidsInitiaux: Record<string, number>;

const saisie = (i: Partial<IdeeSaisie> = {}): IdeeSaisie => ({
  titre: "TEST Idée Pilotez vos projets avec l’IA",
  description: "Assistants d’IA générative pour le pilotage de projets industriels.",
  enjeu: "IA et transformation numérique",
  secteur: "Industrie",
  thematique: "IA",
  catalogue: "socle",
  public_cible: "Chefs de projet",
  dispositifs: ["inter"],
  duree_indicative: "2 jours",
  arguments: [{ texte: "Demande en hausse", note_ids: [] }],
  risques: [],
  ...i,
});
// 16 + 14 + 9 + 10.5 + 15 + 99 (borné à 15)
const NOTES: NoteCritere[] = [
  { critere: "alignement", note: 16, justification: "Enjeu IA" },
  { critere: "demande", note: 14, justification: "" },
  { critere: "urgence", note: 9, justification: "" },
  { critere: "differenciation", note: 10.5, justification: "" },
  { critere: "faisabilite", note: 15, justification: "" },
  { critere: "financabilite", note: 99, justification: "" },
];

beforeAll(async () => {
  [admin, concepteur, lecteur, formateur] = await Promise.all(
    ["admin", "concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)),
  );
  poidsInitiaux = Object.fromEntries((await criteres(service)).map((c) => [c.code, c.poids]));
  const { data } = await service
    .from("veille_notes")
    .insert({ flux: "metiers", titre: "TEST note : offres d’emploi IA en hausse", resume: "Résumé" })
    .select("id")
    .single();
  noteId = data!.id;
  await service.from("veille_sources").insert({ note_id: noteId, url: "https://exemple.fr/offres", titre: "Exemple" });
});

afterAll(async () => {
  await admin.rpc("appliquer_poids", { p_poids: poidsInitiaux });
  await service.from("programmes").delete().like("titre", "TEST Idée%");
  await service.from("idees").delete().like("titre", "TEST Idée%");
  await service.from("veille_notes").delete().eq("id", noteId);
});

describe("enregistrement d'une idée", () => {
  let id: string;

  it("calcule le total en base, borne chaque note à son poids et relie les notes de veille", async () => {
    const r = await sauverIdee(concepteur, saisie({ arguments: [{ texte: "Offres d’emploi en hausse", note_ids: [noteId] }] }), NOTES, {});
    id = r.id;
    expect(r).toMatchObject({ exclusion: null, alerte_plateau: false });
    const idee = (await chargerIdee(concepteur, id))!;
    expect(idee.score_total).toBe(79.5);
    expect(idee.scores.find((s) => s.critere === "financabilite")).toMatchObject({ poids: 15, note: 15 });
    expect(idee.statut).toBe("proposee");
    expect(idee.notes.map((n) => n.titre)).toEqual(["TEST note : offres d’emploi IA en hausse"]);
    expect(idee.notes[0].sources[0].url).toBe("https://exemple.fr/offres");
  });

  it("une modification remplace les notes et recalcule le total", async () => {
    await sauverIdee(concepteur, saisie(), NOTES.map((n) => ({ ...n, note: 5 })), { id });
    const idee = (await chargerIdee(concepteur, id))!;
    expect(idee.score_total).toBe(30);
    expect(idee.notes).toEqual([]);
  });

  it("une idée hors périmètre est enregistrée rejetée, avec son motif, et ne peut pas être retenue", async () => {
    const r = await sauverIdee(concepteur, saisie({ titre: "TEST Idée Coaching des managers" }), NOTES, { statut: "retenue" });
    const idee = (await chargerIdee(concepteur, r.id))!;
    expect(idee.statut).toBe("rejetee");
    expect(idee.motif_rejet).toBe("Thématique hors périmètre : coaching / supervision d'équipes.");
    await expect(changerStatut(concepteur, r.id, "retenue", null)).rejects.toThrow(/ne peut pas être retenue/);
  });

  it("un rejet manuel exige un motif ; la base refuse un rejet sans motif", async () => {
    await expect(changerStatut(concepteur, id, "rejetee", " ")).rejects.toThrow(/motif/);
    const { error } = await concepteur.from("idees").update({ statut: "rejetee", motif_rejet: null }).eq("id", id);
    expect(error?.message).toMatch(/idees_rejet_motive/);
    await changerStatut(concepteur, id, "retenue", null);
    expect((await chargerIdee(concepteur, id))!.statut).toBe("retenue");
  });

  it("l'alerte plateau est posée hors fabrication additive", async () => {
    const enr = await sauverIdee(concepteur, saisie({ titre: "TEST Idée Câblage de postes HTA", thematique: "HT", description: "Travaux pratiques sur banc d'essai." }), [], {});
    const fa = await sauverIdee(concepteur, saisie({ titre: "TEST Idée Impression 3D métal", thematique: "FA", description: "Travaux pratiques sur banc d'essai." }), [], {});
    expect(enr.alerte_plateau).toBe(true);
    expect(fa.alerte_plateau).toBe(false);
    expect((await chargerIdee(concepteur, enr.id))!.score_total).toBeNull(); // pas de note → pas de total
  });
});

describe("droits", () => {
  it("le lecteur lit les idées mais ne peut pas en créer", async () => {
    const idees = await listerIdees(lecteur, {});
    expect(idees.some((i) => i.titre.startsWith("TEST Idée"))).toBe(true);
    await expect(sauverIdee(lecteur, saisie({ titre: "TEST Idée du lecteur" }), [], {})).rejects.toThrow(/row-level security/);
  });

  it("le formateur ne voit aucune idée", async () => {
    expect(await listerIdees(formateur, {})).toEqual([]);
  });

  it("seul l'admin peut changer la pondération", async () => {
    const { error } = await concepteur.rpc("appliquer_poids", { p_poids: poidsInitiaux });
    expect(error?.message).toMatch(/administrateurs/);
  });
});

describe("pondération éditable", () => {
  it("ré-échelonne les notes existantes et recalcule les totaux (alignement 20 → 30, demande 20 → 10)", async () => {
    const r = await sauverIdee(concepteur, saisie({ titre: "TEST Idée pondération" }), NOTES, {});
    const { error: refus } = await admin.rpc("appliquer_poids", { p_poids: { ...poidsInitiaux, alignement: 30 } });
    expect(refus?.message).toMatch(/somme des poids doit faire 100 \(actuellement 110\)/);

    const { error } = await admin.rpc("appliquer_poids", { p_poids: { ...poidsInitiaux, alignement: 30, demande: 10 } });
    expect(error).toBeNull();
    const idee = (await chargerIdee(concepteur, r.id))!;
    expect(idee.scores.find((s) => s.critere === "alignement")).toMatchObject({ poids: 30, note: 24 }); // 16/20 → 24/30
    expect(idee.scores.find((s) => s.critere === "demande")).toMatchObject({ poids: 10, note: 7 }); // 14/20 → 7/10
    expect(idee.score_total).toBe(80.5); // 24 + 7 + 9 + 10.5 + 15 + 15

    const { data: journal } = await service.from("audit_log").select("action").eq("action", "ponderation").limit(1);
    expect(journal).toHaveLength(1);
  });
});
