// Module e-learning, étape 1 : lecture du déroulé, transposition, durées, garde-fous (fonctions pures).
import { describe, expect, it } from "vitest";
import { FICHE_IA_300, FICHE_SOFT_300 } from "@/lib/fiche/exemples";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import type { Deroule, LigneDeroule } from "@/lib/pipeline/schemas";
import {
  ALERTE_EQUIPEMENT, changementsDeroule, duree, empreinteDeroule, estPause, fusionnerTransposition, lireReglages,
  moduleVisible, objectifsIdentiques, reprendreLignes, sequencesDuDeroule, totaux,
  type LigneTranspositionIA,
} from "@/lib/elearning/regles";
import { filtrerBenchmark } from "@/lib/elearning/benchmark";
import { SYSTEME_CONCEPTEUR, messageRecommandation, messageTransposition, systemeElearning } from "@/lib/elearning/prompts";

const ligne = (o: Partial<LigneDeroule>): LigneDeroule => ({
  horaire: "", duree_heures: 0.5, objectif_general: "Séquence", sous_objectifs: "", methodes: "", contenus: "", ressources: "", evaluation: "", ...o,
});

const D: Deroule = {
  objectif_strategique: "Analyser un DCE avec l’IA",
  blocs: [
    { titre: "JOUR J - 3 jours", type: "avant", lignes: [ligne({ duree_heures: 0, objectif_general: "Situer son niveau", methodes: "Quiz en ligne" })] },
    {
      titre: "Jour 1 - Module 1", type: "module", lignes: [
        ligne({ duree_heures: 0.5, objectif_general: "Ouvrir la formation", methodes: "Tour de table, recueil des attentes" }),
        ligne({ duree_heures: 1.5, objectif_general: "Structurer un prompt", methodes: "Atelier de production en binôme" }),
        ligne({ duree_heures: 0.25, objectif_general: "Pause" }),
        ligne({ duree_heures: 1, objectif_general: "Imprimer une pièce", methodes: "Manipulation sur machine", ressources: "Imprimante 3D" }),
      ],
    },
  ],
};

const ia = (ordre: number, p: Partial<LigneTranspositionIA> = {}): LigneTranspositionIA => ({
  ordre, bloom: "appliquer", decision: "elearning", type_activite: "cas_decisions", activite: `Activité ${ordre}`,
  justification: "Parce que.", duree_elearning_min: 10, alerte: "", ...p,
});

describe("séquences du déroulé", () => {
  it("numérote toutes les séquences dans l'ordre, pauses exclues, durée en minutes", () => {
    const s = sequencesDuDeroule(D);
    expect(s.map((x) => [x.ordre, x.bloc, x.ligne, x.duree_presentiel_min])).toEqual([[1, 0, 0, 0], [2, 1, 0, 30], [3, 1, 1, 90], [4, 1, 3, 60]]);
    expect(s.some((x) => x.sequence.objectif_general === "Pause")).toBe(false);
  });
  it("reconnaît les pauses et le déjeuner", () => {
    expect(estPause(ligne({ objectif_general: "Pause déjeuner" }))).toBe(true);
    expect(estPause(ligne({ objectif_general: "Déjeuner" }))).toBe(true);
    expect(estPause(ligne({ objectif_general: "Analyser la pause d’un chantier", methodes: "Étude de cas" }))).toBe(false);
  });
  it("lit un déroulé réel (déroulé de départ de deux formations)", () => {
    for (const f of [FICHE_IA_300, FICHE_SOFT_300]) {
      const s = sequencesDuDeroule(derouleDeDepart(f));
      expect(s.length).toBeGreaterThan(3);
      expect(new Set(s.map((x) => x.ordre)).size).toBe(s.length);
    }
  });
});

describe("changements du déroulé (rien n'est écrasé, tout est signalé)", () => {
  it("empreinte stable, puis séquence modifiée, ajoutée, supprimée", () => {
    expect(empreinteDeroule(D)).toBe(empreinteDeroule(structuredClone(D)));
    const c = structuredClone(D);
    c.blocs[1].lignes[1].methodes = "Démonstration du formateur";
    c.blocs[1].lignes.push(ligne({ objectif_general: "Débriefer", methodes: "Débriefing collectif" }));
    expect(empreinteDeroule(c)).not.toBe(empreinteDeroule(D));
    expect(changementsDeroule(D, c)).toEqual([
      { nature: "modifiee", ordre: 3, titre: "Structurer un prompt" },
      { nature: "ajoutee", ordre: 5, titre: "Débriefer" },
    ]);
    const sans = structuredClone(D);
    sans.blocs[1].lignes.splice(0, 1);
    expect(changementsDeroule(D, sans)).toEqual([{ nature: "supprimee", ordre: 2, titre: "Ouvrir la formation" }]);
    expect(changementsDeroule(D, structuredClone(D))).toEqual([]);
  });
});

describe("fusion de la transposition", () => {
  const seq = sequencesDuDeroule(D);
  it("une ligne par séquence, durées présentiel reprises du déroulé", () => {
    const f = fusionnerTransposition(seq, [ia(1, { type_activite: "positionnement" }), ia(2, { decision: "synchrone", type_activite: "classe_virtuelle" }), ia(3, { duree_elearning_min: 25 }), ia(4)]);
    expect(f.map((l) => [l.ordre, l.decision, l.duree_presentiel_min, l.duree_elearning_min])).toEqual([
      [1, "elearning", 0, 10], [2, "synchrone", 30, 0], [3, "elearning", 90, 25], [4, "non_transposable", 60, 0],
    ]);
  });
  it("pratique sur équipement : alerte obligatoire et jamais en e-learning", () => {
    const f = fusionnerTransposition(seq, [ia(1), ia(2), ia(3), ia(4)]);
    expect(f[3].alerte).toContain(ALERTE_EQUIPEMENT);
    expect(f[3].decision).toBe("non_transposable");
  });
  it("refuse une séquence oubliée ou inventée", () => {
    expect(() => fusionnerTransposition(seq, [ia(1), ia(2), ia(3)])).toThrow(/oubliées.*S4/);
    expect(() => fusionnerTransposition(seq, [ia(1), ia(2), ia(3), ia(4), ia(9)])).toThrow(/inconnues.*9/);
  });
  it("conserve les lignes corrigées à la main (si la séquence n'a pas changé)", () => {
    const avant = fusionnerTransposition(seq, [ia(1), ia(2), ia(3), ia(4)]);
    avant[2] = { ...avant[2], activite: "Corrigée par l’équipe", modifie_main: true };
    const apres = fusionnerTransposition(seq, [ia(1), ia(2), ia(3, { activite: "Nouvelle" }), ia(4)], avant);
    expect(apres[2].activite).toBe("Corrigée par l’équipe");
    expect(apres[2].modifie_main).toBe(true);
    expect(apres[1].activite).toBe("Activité 2");
  });
  it("après un changement du déroulé, garde les lignes des séquences inchangées, renumérotées", () => {
    const f = fusionnerTransposition(seq, [ia(1), ia(2), ia(3), ia(4)]);
    const c = structuredClone(D);
    c.blocs[1].lignes.splice(0, 1); // S2 supprimée
    c.blocs[1].lignes[0].methodes = "Démonstration"; // S3 modifiée
    const gardees = reprendreLignes(sequencesDuDeroule(c), f);
    expect(gardees.map((l) => [l.ordre, l.objectif])).toEqual([[1, "Situer son niveau"], [3, "Imprimer une pièce"]]);
  });
});

describe("durées", () => {
  const lignes = [
    { decision: "elearning" as const, duree_presentiel_min: 90, duree_elearning_min: 25 },
    { decision: "synchrone" as const, duree_presentiel_min: 60, duree_elearning_min: 0 },
    { decision: "non_transposable" as const, duree_presentiel_min: 60, duree_elearning_min: 0 },
    { decision: "elearning" as const, duree_presentiel_min: 30, duree_elearning_min: 15 },
  ];
  it("ligne de total : présentiel, e-learning, synchrone, gardé sur site", () => {
    expect(totaux(lignes, null)).toEqual({ presentiel_min: 240, elearning_min: 40, synchrone_min: 60, presentiel_garde_min: 60, ecart: null });
  });
  it("signale un écart de plus de 20 % avec la durée visée, sans jamais proposer de remplir", () => {
    expect(totaux(lignes, 45).ecart).toBeNull();
    expect(totaux(lignes, 90).ecart?.message).toMatch(/plus court.*on ne remplit pas/);
    expect(totaux(lignes, 20).ecart?.message).toMatch(/dépasse/);
  });
  it("formate les durées", () => {
    expect([duree(40), duree(60), duree(95), duree(420)]).toEqual(["40 min", "1 h", "1 h 35", "7 h"]);
  });
});

describe("réglages et visibilité du module", () => {
  it("masqué par défaut, valeurs par défaut sûres", () => {
    expect(lireReglages(null)).toEqual({ visibilite: "masque", mots_par_minute: 200, seuil_reussite: 80, essais: 2 });
    expect(lireReglages({ visibilite: "n’importe quoi", seuil_reussite: 500 })).toMatchObject({ visibilite: "masque", seuil_reussite: 80 });
  });
  it("masqué : personne ; admin : administrateurs ; tous : tout le monde", () => {
    expect(["admin", "concepteur", "formateur"].map((r) => moduleVisible({ visibilite: "masque" }, r))).toEqual([false, false, false]);
    expect(["admin", "concepteur"].map((r) => moduleVisible({ visibilite: "admin" }, r))).toEqual([true, false]);
    expect(moduleVisible({ visibilite: "tous" }, "formateur")).toBe(true);
  });
});

describe("benchmark : aucun lien inventé", () => {
  const f = (lien: string) => ({ nom: "F", organisme: "O", lien, format: "", a_retenir: "" });
  it("écarte les liens invalides, en double ou jamais consultés", () => {
    const consultees = new Set(["exemple.fr/formation-dce", "autre.fr/cyber"]);
    const r = filtrerBenchmark([f("https://www.exemple.fr/formation-dce"), f("https://exemple.fr/formation-dce/"), f("pas un lien"), f("https://invente.fr/x"), f("https://autre.fr/cyber")], consultees);
    expect(r.retenues.map((x) => x.lien)).toEqual(["https://www.exemple.fr/formation-dce", "https://autre.fr/cyber"]);
    expect(r.ecartees).toBe(3);
  });
});

describe("consignes de l'IA", () => {
  it("le prompt système du concepteur est repris tel quel, avec ses interdits", () => {
    expect(SYSTEME_CONCEPTEUR).toContain("TA SOURCE EST LE DÉROULÉ PÉDAGOGIQUE FOURNI.");
    expect(SYSTEME_CONCEPTEUR).toContain("L'expression « argent public ».");
    const s = systemeElearning("SIGNATURE");
    expect(s[0].text).toBe(SYSTEME_CONCEPTEUR);
    expect(s.at(-1)).toMatchObject({ cache_control: { type: "ephemeral" } });
    expect(s.map((b) => b.text).join()).toContain("PROMPT11");
    // Le préfixe mis en cache ne dépend pas de la formation
    expect(JSON.stringify(systemeElearning("SIGNATURE"))).toBe(JSON.stringify(s));
  });
  it("le message de transposition liste toutes les séquences et les objectifs mot pour mot", () => {
    const objectifs = ["Comprendre l'intelligence artificielle générative et le prompt engineering", "Accélérer l'analyse d'un DCE et la décision go/no-go grâce à l’IA"];
    const m = messageTransposition("Appels d’offres : analysez efficacement un DCE avec l’IA", objectifs, FICHE_IA_300, D, { format: "mixte", duree_visee_min: 60, public_cible: "Chargés d’affaires", contexte_metier: "BTP", equipement: "" });
    for (const o of objectifs) expect(m).toContain(o);
    for (const n of [1, 2, 3, 4]) expect(m).toContain(`### S${n} `);
    expect(m).not.toContain("### S5 ");
    expect(m).toContain("S1 à S4");
    expect(m).toContain("Format choisi : Mixte (blended)");
    expect(messageRecommandation("T", objectifs, FICHE_IA_300, D, { format: "integral", duree_visee_min: null, public_cible: "", contexte_metier: "", equipement: "" })).toContain("Format choisi : non choisi");
  });
  it("objectifs identiques mot pour mot", () => {
    expect(objectifsIdentiques(["a", "b"], ["a", "b"])).toBe(true);
    expect(objectifsIdentiques(["a", "b"], ["a", "b "])).toBe(false);
  });
});
