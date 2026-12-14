// Étape 8 : pipeline contre la base locale, avec un modèle simulé (aucun appel à l'API).
// Ordre imposé, enchaînement complet, étapes suivantes « à relancer », corrections à la main,
// erreurs, consignes modifiées par l'admin, droits par rôle et journal.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme, modeles } from "@/lib/programmes";
import { ETAPES } from "@/lib/pipeline/etapes";
import type { DemandeEtape } from "@/lib/ia/executer-etape";
import {
  chargerPipeline,
  confirmerEtape,
  consignes,
  enregistrerConsigne,
  ErreurPipeline,
  executerEtape,
  modifierSortieTexte,
  reinitialiserConsigne,
  sortieExportable,
} from "@/lib/pipeline/pipeline";
import { DEROULE_IA300, sortieType } from "./fixtures/pipeline";

let admin: SupabaseClient, concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
let idConcepteur: string, programmeId: string;
const demandes: DemandeEtape[] = [];

/** Modèle simulé : renvoie une sortie conforme au type de l'étape et garde la demande. */
const simule = async (d: DemandeEtape) => {
  demandes.push(d);
  const code = d.contenu.at(-1)!.text.match(/l’étape (PROMPT\d+)/)![1];
  return { sortie: sortieType(d.type, code), modele: `${d.modele}-simulé`, usage: { entree: 1000, sortie: 500, cache_lu: 800, cache_ecrit: 0 } };
};

const statuts = async () => (await chargerPipeline(concepteur, programmeId))!.etapes.map((e) => `${e.code}:${e.statut}`);

beforeAll(async () => {
  [admin, concepteur, lecteur, formateur] = await Promise.all(["admin", "concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
  idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, { ...FICHE_IA_300, titre: "TEST PIPELINE Exploitez l’IA générative" }, {
    auteur: idConcepteur,
    origine: "libre",
    motif: "Test pipeline",
  });
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST PIPELINE%");
  await service.from("pipeline_prompts").delete().in("code", ["PROMPT9"]);
});

describe("exécution du pipeline", () => {
  it("part de 16 étapes à faire et impose l'ordre", async () => {
    const p = (await chargerPipeline(concepteur, programmeId))!;
    expect(p.etapes).toHaveLength(16);
    expect(p.etapes.every((e) => e.statut === "a_faire")).toBe(true);
    expect(p.etapes.map((e) => e.executable)).toEqual([true, ...Array(15).fill(false)]);
    await expect(executerEtape(concepteur, programmeId, "PROMPT5", { profilId: idConcepteur, appel: simule })).rejects.toThrow(
      "Terminez d’abord les étapes précédentes",
    );
    await expect(executerEtape(concepteur, programmeId, "PROMPT42", { profilId: idConcepteur, appel: simule })).rejects.toThrow(ErreurPipeline);
  });

  it("enchaîne les 16 étapes ; chaque étape reçoit la fiche et toutes les sorties précédentes", async () => {
    for (const e of ETAPES) {
      const r = await executerEtape(concepteur, programmeId, e.code, { profilId: idConcepteur, appel: simule, precision: e.code === "PROMPT6" ? "Public de techniciens" : "" });
      expect(r, e.code).toMatchObject({ statut: "termine", controles: { erreurs: [] } });
    }
    expect(demandes).toHaveLength(16);
    const p6 = demandes[2];
    expect(p6.contenu).toHaveLength(4); // fiche, PROMPT4, PROMPT5, consigne
    expect(p6.contenu[0].text).toContain("TEST PIPELINE Exploitez l’IA générative");
    expect(p6.contenu[0].text).toContain('"duree_heures": 3.5');
    expect(p6.contenu.at(-1)!.text).toContain("Public de techniciens");
    expect(demandes[15].contenu).toHaveLength(17);
    expect(demandes[11].type).toBe("deroule");

    // Modèle selon l'étape : conception par défaut, tâches courantes pour 14, 16, 17 et 18
    const m = await modeles(concepteur);
    expect(demandes.filter((d) => d.modele === m.courant).map((d) => d.contenu.at(-1)!.text.match(/PROMPT\d+/)![0])).toEqual([
      "PROMPT14", "PROMPT16", "PROMPT17", "PROMPT18",
    ]);

    const p = (await chargerPipeline(concepteur, programmeId))!;
    expect(p.etapes.every((e) => e.statut === "termine")).toBe(true);
    const d = p.etapes.find((e) => e.code === "PROMPT15")!;
    expect(d.sortie).toEqual(DEROULE_IA300);
    expect(d.modele).toBe(`${m.conception}-simulé`);
    expect(d.usage.cache_lu).toBe(800);
    expect(p.etapes.find((e) => e.code === "PROMPT6")!.precision).toBe("Public de techniciens");
    expect("sortie" in sortieExportable(p, "PROMPT15")).toBe(true);
  });

  it("relancer une étape rend les étapes suivantes « à relancer » et bloque la suite", async () => {
    const r = await executerEtape(concepteur, programmeId, "PROMPT10", { profilId: idConcepteur, appel: simule });
    expect(r.invalidees).toBe(9);
    const s = await statuts();
    expect(s.slice(0, 7).every((x) => x.endsWith(":termine"))).toBe(true);
    expect(s.slice(7).every((x) => x.endsWith(":obsolete"))).toBe(true);
    const p = (await chargerPipeline(concepteur, programmeId))!;
    expect(p.etapes.find((e) => e.code === "PROMPT11")!.executable).toBe(true);
    expect(p.etapes.find((e) => e.code === "PROMPT12")!.executable).toBe(false);
    // Un export n'utilise pas une étape à relancer
    expect(sortieExportable(p, "PROMPT15")).toEqual({ erreur: "L’étape PROMPT15 · Déroulé pédagogique détaillé n’est pas terminée." });
  });

  it("garde une étape telle quelle, ou la corrige à la main", async () => {
    await confirmerEtape(concepteur, programmeId, "PROMPT11");
    await expect(confirmerEtape(concepteur, programmeId, "PROMPT11")).rejects.toThrow("n’est pas à relancer");
    const { invalidees } = await modifierSortieTexte(concepteur, programmeId, "PROMPT11", {
      synthese: "### Activités revues\nChaque module alterne démonstration et atelier en binôme sur un cas réel apporté par les participants.",
      points_cles: ["  Atelier en binôme ", ""],
      points_a_valider: [],
    });
    expect(invalidees).toBe(0); // les suivantes étaient déjà à relancer
    const e = (await chargerPipeline(concepteur, programmeId))!.etapes.find((x) => x.code === "PROMPT11")!;
    expect(e).toMatchObject({ statut: "termine", modifie_main: true, sortie: { points_cles: ["Atelier en binôme"] } });
    await expect(modifierSortieTexte(concepteur, programmeId, "PROMPT15", { synthese: "x", points_cles: [], points_a_valider: [] })).rejects.toThrow(
      "Seules les étapes d’analyse se corrigent à la main",
    );
  });

  it("une erreur du modèle laisse l'étape en erreur, sans perdre la sortie précédente", async () => {
    const r = await executerEtape(concepteur, programmeId, "PROMPT12", {
      profilId: idConcepteur,
      appel: async () => { throw new Error("Réponse tronquée"); },
    });
    expect(r).toEqual({ statut: "erreur", erreur: "Réponse tronquée", invalidees: 0 });
    const p = (await chargerPipeline(concepteur, programmeId))!;
    const e = p.etapes.find((x) => x.code === "PROMPT12")!;
    expect(e.statut).toBe("erreur");
    expect(e.erreur).toBe("Réponse tronquée");
    expect(e.sortie).toBeTruthy();
    expect(p.etapes.find((x) => x.code === "PROMPT13")!.executable).toBe(false);
  });

  it("enregistre les erreurs de contrôle et bloque l'export de l'étape", async () => {
    for (const code of ["PROMPT12", "PROMPT13", "PROMPT14"]) await executerEtape(concepteur, programmeId, code, { profilId: idConcepteur, appel: simule });
    const faux = structuredClone(DEROULE_IA300);
    faux.blocs[1].lignes[0].duree_heures = 2;
    const r = await executerEtape(concepteur, programmeId, "PROMPT15", {
      profilId: idConcepteur,
      appel: async () => ({ sortie: faux, modele: "simulé", usage: { entree: 1, sortie: 1, cache_lu: 0, cache_ecrit: 0 } }),
    });
    expect(r.statut).toBe("termine");
    expect(r.controles!.erreurs.join()).toContain("(5.25 h) ne correspond pas à la durée de la formation (3.5 h)");
    const p = (await chargerPipeline(concepteur, programmeId))!;
    expect(sortieExportable(p, "PROMPT15")).toEqual({ erreur: "L’étape PROMPT15 · Déroulé pédagogique détaillé présente des erreurs à corriger avant l’export." });
    // Une sortie hors format est refusée
    const r2 = await executerEtape(concepteur, programmeId, "PROMPT15", {
      profilId: idConcepteur,
      appel: async () => ({ sortie: { blocs: "non" }, modele: "simulé", usage: { entree: 1, sortie: 1, cache_lu: 0, cache_ecrit: 0 } }),
    });
    expect(r2.statut).toBe("erreur");
  });
});

describe("consignes", () => {
  it("brouillons par défaut ; l'admin remplace une consigne et les exécutions passées le signalent", async () => {
    const avant = await consignes(concepteur);
    expect([...avant.values()].every((c) => !c.definitif && !c.personnalisee)).toBe(true);

    await enregistrerConsigne(admin, "PROMPT9", { texte: "Texte PROMPT9 définitif fourni par l’équipe ESME.", usage: "courant", definitif: true });
    const c = (await consignes(lecteur)).get("PROMPT9")!;
    expect(c).toMatchObject({ texte: "Texte PROMPT9 définitif fourni par l’équipe ESME.", usage: "courant", definitif: true, personnalisee: true });
    const p = (await chargerPipeline(concepteur, programmeId))!;
    expect(p.etapes.find((e) => e.code === "PROMPT9")!.consigne_modifiee).toBe(true);
    expect(p.etapes.find((e) => e.code === "PROMPT8")!.consigne_modifiee).toBe(false);

    await expect(enregistrerConsigne(admin, "PROMPT9", { texte: "court", usage: "courant", definitif: true })).rejects.toThrow("au moins 20 caractères");
    await expect(enregistrerConsigne(concepteur, "PROMPT9", { texte: "Tentative d’un concepteur sur la consigne.", usage: "courant", definitif: true })).rejects.toThrow(
      "Enregistrement impossible",
    );
    await reinitialiserConsigne(admin, "PROMPT9");
    expect((await consignes(admin)).get("PROMPT9")!.personnalisee).toBe(false);
  });
});

describe("droits et journal", () => {
  it("un lecteur lit le pipeline mais ne peut rien exécuter ; un formateur non attribué ne le voit pas", async () => {
    expect((await chargerPipeline(lecteur, programmeId))!.etapes[0].statut).toBe("termine");
    await expect(executerEtape(lecteur, programmeId, "PROMPT4", { profilId: idConcepteur, appel: simule })).rejects.toThrow(
      "Enregistrement de l’étape impossible",
    );
    expect(await chargerPipeline(formateur, programmeId)).toBeNull();
  });

  it("chaque exécution est inscrite au journal", async () => {
    // Le journal référence chaque ligne d'étape par son identifiant
    const { data: lignes } = await service.from("pipeline_etapes").select("id").eq("programme_id", programmeId);
    const { data } = await service
      .from("audit_log")
      .select("action, profil_id")
      .eq("objet_type", "pipeline_etapes")
      .in("objet_id", lignes!.map((l) => l.id));
    expect(data!.length).toBeGreaterThan(30);
    expect(data!.every((l) => l.profil_id === idConcepteur)).toBe(true);
  });
});
