// Module e-learning contre la base locale : création à partir du déroulé (copie, original
// intact), droits par rôle, garde-fous de validation, notifications.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { chargerElearning, creerElearning, ecrireTransposition, listerElearnings } from "@/lib/elearning/donnees";
import { fusionnerTransposition, lireReglages, sequencesDuDeroule } from "@/lib/elearning/regles";

let concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
let idConcepteur: string, idFormateur: string, programmeId: string, elearningId: string;
const FICHE = { ...FICHE_IA_300, duree_jours: 1, titre: "TEST ELEARNING Exploitez l’IA générative" };
const debut = new Date().toISOString();

beforeAll(async () => {
  [concepteur, lecteur, formateur] = await Promise.all(["concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
  idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
  idFormateur = (await formateur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, FICHE, { auteur: idConcepteur, origine: "libre", motif: "Test e-learning" });
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST ELEARNING%");
  await service.from("notifications").delete().gte("created_at", debut).like("lien", "/elearning/%");
});

describe("création à partir du déroulé", () => {
  it("le module est masqué par défaut", async () => {
    const { data } = await service.from("reglages").select("valeur").eq("cle", "elearning").single();
    expect(lireReglages(data!.valeur).visibilite).toBe("masque");
  });

  it("refuse une formation qui n'a que le déroulé de départ (gabarit)", async () => {
    await expect(creerElearning(concepteur, programmeId)).rejects.toThrow(/conception guidée/);
  });

  it("copie mot pour mot l'intitulé, les objectifs et le déroulé ; l'original reste intact", async () => {
    const deroule = derouleDeDepart(FICHE, "IA");
    await concepteur.from("programme_deroules").insert({ programme_id: programmeId, deroule });
    const { data: avant } = await service.from("programme_deroules").select("deroule, updated_at").eq("programme_id", programmeId).single();

    elearningId = await creerElearning(concepteur, programmeId);
    const c = await chargerElearning(concepteur, elearningId);
    expect(c!.e.titre).toBe(FICHE.titre);
    expect(c!.e.objectifs).toEqual(FICHE.objectifs);
    expect(c!.e.source_deroule).toEqual(deroule);
    expect(c!.e).toMatchObject({ etape: "cadrage", statut: "brouillon", source_origine: "modifie", cree_par: idConcepteur });

    const lignes = fusionnerTransposition(
      sequencesDuDeroule(deroule),
      sequencesDuDeroule(deroule).map((s) => ({ ordre: s.ordre, bloom: "appliquer", decision: "elearning", type_activite: "cas_decisions", activite: "A", justification: "J", duree_elearning_min: 10, alerte: "" })),
    );
    await ecrireTransposition(concepteur, elearningId, lignes);
    await ecrireTransposition(concepteur, elearningId, lignes); // rejouable (remplace)
    expect((await chargerElearning(concepteur, elearningId))!.lignes).toHaveLength(lignes.length);

    const { data: apres } = await service.from("programme_deroules").select("deroule, updated_at").eq("programme_id", programmeId).single();
    expect(apres).toEqual(avant);
    const { data: p } = await service.from("programme_sections").select("contenu").eq("programme_id", programmeId).eq("type", "objectifs").single();
    expect(p!.contenu).toEqual({ valeur: FICHE.objectifs });
    expect((await listerElearnings(concepteur, programmeId)).map((e) => e.id)).toEqual([elearningId]);
  });
});

describe("droits", () => {
  it("lecteur : voit, ne modifie ni ne crée", async () => {
    expect((await lecteur.from("elearnings").select("id").eq("id", elearningId)).data).toHaveLength(1);
    const { data } = await lecteur.from("elearnings").update({ public_cible: "x" }).eq("id", elearningId).select("id");
    expect(data).toHaveLength(0);
    const { error } = await lecteur.from("elearnings").insert({ programme_id: programmeId, titre: "x", source_deroule: {}, source_origine: "modifie", source_empreinte: "x" });
    expect(error).not.toBeNull();
  });

  it("formateur non attribué : ne voit rien ; attribué : corrige le cadrage et les lignes", async () => {
    expect((await formateur.from("elearnings").select("id").eq("id", elearningId)).data).toHaveLength(0);
    await service.from("programme_formateurs").insert({ programme_id: programmeId, profil_id: idFormateur });
    const { data } = await formateur.from("elearnings").update({ contexte_metier: "Bureau d’études" }).eq("id", elearningId).select("id");
    expect(data).toHaveLength(1);
    const { data: l } = await formateur.from("elearning_transpositions").update({ activite: "Corrigée", modifie_main: true }).eq("elearning_id", elearningId).eq("ordre", 1).select("id");
    expect(l).toHaveLength(1);
  });

  it("formateur : ne valide pas, ne publie pas, ne change pas la copie des objectifs", async () => {
    for (const maj of [{ statut: "publie" }, { validations: { transposition: { par: idFormateur } } }, { objectifs: ["Autre"] }]) {
      const { error } = await formateur.from("elearnings").update(maj).eq("id", elearningId);
      expect(error?.message).toMatch(/Seuls l'administration et les concepteurs/);
    }
    const { error } = await formateur.from("elearning_apercus").insert({ elearning_id: elearningId, jeton_hash: "x", expire_le: new Date().toISOString() });
    expect(error).not.toBeNull();
  });

  it("une fois le module validé, le formateur ne le modifie plus", async () => {
    await concepteur.from("elearnings").update({ statut: "valide" }).eq("id", elearningId);
    const { data } = await formateur.from("elearnings").update({ contexte_metier: "Après validation" }).eq("id", elearningId).select("id");
    expect(data).toHaveLength(0);
    await concepteur.from("elearnings").update({ statut: "brouillon" }).eq("id", elearningId);
  });
});

describe("notifications des tâches IA", () => {
  it("transposition prête puis en échec : prévient la personne qui l'a lancée, avec le lien", async () => {
    const g = { tache: "transposition", libelle: "Transposition", statut: "en_cours", par: idConcepteur, debut: new Date().toISOString() };
    await concepteur.from("elearnings").update({ generation: g }).eq("id", elearningId);
    await concepteur.from("elearnings").update({ generation: { ...g, statut: "pret" } }).eq("id", elearningId);
    await concepteur.from("elearnings").update({ generation: { ...g, statut: "pret" }, public_cible: "y" }).eq("id", elearningId); // pas de nouveau changement d'état
    await concepteur.from("elearnings").update({ generation: { ...g, statut: "echec", message: "Délai dépassé" } }).eq("id", elearningId);
    const { data } = await concepteur.from("notifications").select("type, titre, message, lien").gte("created_at", debut).like("lien", "/elearning/%").order("created_at");
    expect(data).toMatchObject([
      { type: "pret", titre: "Transposition prête", message: FICHE.titre, lien: `/elearning/${elearningId}` },
      { type: "echec", titre: "Transposition : échec" },
    ]);
    expect(data![1].message).toContain("Délai dépassé");
  });
});
