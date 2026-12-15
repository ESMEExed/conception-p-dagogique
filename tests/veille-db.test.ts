// Étape 6 : veille contre la base locale. Exécution d'un flux avec une recherche simulée
// (le tri des faits et l'enregistrement sont réels), contraintes SQL et RLS.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerNoteManuelle, chargerNote, dernieresExecutions, executerFlux, fluxEnCours, listerNotes, NoteInvalide, ouvrirExecution, poursuivreFlux } from "@/lib/veille/veille";
import { MOTIF_NON_CONSULTEE, MOTIF_SANS_URL, normaliserUrl, type Flux } from "@/lib/veille/regles";
import type { ResultatRecherche } from "@/lib/ia/rechercher-veille";
import { ErreurIA } from "@/lib/ia/client";
import { connecter, service } from "./helpers";

let concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
const A = "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT-TEST";
const B = "https://eur-lex.europa.eu/eli/test";

/** Recherche simulée : renvoie la sortie donnée, avec A et B comme seules URL consultées. */
const simulee = (sortie: Partial<ResultatRecherche["sortie"]>) => async (): Promise<ResultatRecherche> => ({
  sortie: {
    titre: "TEST veille : nouvelles certifications",
    resume: "Résumé.",
    date_publication: "2026-12-01",
    thematique: "IA",
    aucune_source: false,
    faits: [],
    tags_enjeux: ["IA et transformation numérique"],
    tags_secteurs: [],
    tags_metiers: ["chef de projet"],
    tags_dispositifs: ["inter"],
    ...sortie,
  },
  consultees: new Set([A, B].map(normaliserUrl)),
  modele: "modele-test",
  usage: { entree: 1, sortie: 1, cache_lu: 0, cache_ecrit: 0, recherches: 1, lectures: 1 },
});

beforeAll(async () => {
  [concepteur, lecteur, formateur] = await Promise.all(["concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
});

afterAll(async () => {
  await service.from("veille_notes").delete().like("titre", "TEST veille%");
  await service.from("veille_notes").delete().like("titre", "Veille % : aucune source vérifiable").eq("modele", "modele-test");
  await service.from("veille_executions").delete().eq("modele", "modele-test");
  await service.from("veille_executions").delete().like("message", "TEST%");
});

describe("exécution d'un flux", () => {
  it("enregistre la note avec les seuls faits sourcés et consigne les faits écartés", async () => {
    const bilan = await executerFlux(concepteur, "reglementaire", {
      declencheur: "manuel",
      rechercher: simulee({
        faits: [
          { texte: "Arrêté publié", url: A, titre_source: "Légifrance", extrait_cite: "Arrêté du…" },
          { texte: "Chiffre sans source", url: "", titre_source: "", extrait_cite: "" },
          { texte: "Page jamais consultée", url: "https://invente.fr/x", titre_source: "", extrait_cite: "" },
          { texte: "Règlement adopté", url: B, titre_source: "EUR-Lex", extrait_cite: "" },
        ],
      }),
    });
    expect(bilan).toMatchObject({ statut: "reussie", retenus: 2 });
    expect(bilan.rejetes.map((r) => r.motif)).toEqual([MOTIF_SANS_URL, MOTIF_NON_CONSULTEE]);

    const note = (await chargerNote(lecteur, bilan.note_id!))!;
    expect(note).toMatchObject({ flux: "reglementaire", origine: "recherche_web", modele: "modele-test", aucune_source: false, thematique: "IA" });
    expect(note.veille_sources.map((s) => [s.fait, s.url])).toEqual([["Arrêté publié", A], ["Règlement adopté", B]]);

    const { data: exec } = await lecteur.from("veille_executions").select("*").eq("note_id", bilan.note_id!).single();
    expect(exec).toMatchObject({ declencheur: "manuel", statut: "reussie", faits_retenus: 2, faits_rejetes: 2 });
    expect(exec.fin).not.toBeNull();
  });

  it("sans source vérifiable, la note le dit et l'exécution est « sans source »", async () => {
    const bilan = await executerFlux(concepteur, "metiers", {
      declencheur: "cron",
      rechercher: simulee({ faits: [{ texte: "Affirmation", url: "", titre_source: "", extrait_cite: "" }] }),
    });
    expect(bilan.statut).toBe("sans_source");
    const note = (await chargerNote(concepteur, bilan.note_id!))!;
    expect(note).toMatchObject({ aucune_source: true, origine: "cron", veille_sources: [] });
    expect(note.resume).toContain("Aucune source vérifiable");
  });

  it("consigne un échec sans lever d'exception", async () => {
    const bilan = await executerFlux(concepteur, "pedagogique" as Flux, {
      declencheur: "manuel",
      rechercher: async () => { throw new ErreurIA("TEST échec simulé", "api"); },
    });
    expect(bilan).toMatchObject({ statut: "echec", note_id: null, message: "TEST échec simulé" });
    const { data } = await concepteur.from("veille_executions").select("statut, fin").eq("message", "TEST échec simulé").single();
    expect(data!.statut).toBe("echec");
  });
});

describe("lancement en arrière-plan", () => {
  it("l'exécution ouverte est « en cours » jusqu'à la fin de la recherche ; au-delà de 10 minutes elle est « interrompue »", async () => {
    const id = await ouvrirExecution(concepteur, "opportunites" as Flux, { declencheur: "manuel" });
    expect(await fluxEnCours(concepteur)).toContain("opportunites");
    const bilan = await poursuivreFlux(concepteur, "opportunites" as Flux, id, {
      declencheur: "manuel",
      rechercher: async () => { throw new ErreurIA("TEST arrière-plan", "api"); },
    });
    expect(bilan.statut).toBe("echec");
    expect(await fluxEnCours(concepteur)).not.toContain("opportunites");

    const ancienne = await ouvrirExecution(concepteur, "opportunites" as Flux, { declencheur: "manuel" });
    await service.from("veille_executions").update({ debut: new Date(Date.now() - 11 * 60_000).toISOString(), message: "TEST interrompue" }).eq("id", ancienne);
    expect(await fluxEnCours(concepteur)).not.toContain("opportunites");
    expect((await dernieresExecutions(concepteur, 50)).find((e) => e.id === ancienne)?.statut).toBe("interrompue");
  });
});

describe("saisie manuelle et contraintes", () => {
  it("refuse une note dont un fait n'a pas d'URL", async () => {
    const saisie = { flux: "metiers", titre: "TEST veille manuelle", resume: "", faits: [{ texte: "Sans source", url: "" }] };
    await expect(creerNoteManuelle(concepteur, saisie)).rejects.toThrow(NoteInvalide);
    expect((await listerNotes(concepteur, { q: "TEST veille manuelle" })).length).toBe(0);
  });

  it("enregistre une note manuelle sourcée, filtrable par tag", async () => {
    const id = await creerNoteManuelle(concepteur, {
      flux: "metiers", titre: "TEST veille manuelle sourcée", resume: "R", faits: [{ texte: "Fait", url: A }],
      tags_secteurs: ["Industrie", "Inventé"], tags_metiers: ["technicien de maintenance"],
    });
    const note = (await chargerNote(concepteur, id))!;
    expect(note).toMatchObject({ origine: "manuelle", tags_secteurs: ["Industrie"] });
    expect((await listerNotes(lecteur, { secteur: "Industrie", q: "TEST veille" })).map((n) => n.id)).toContain(id);
    expect((await listerNotes(lecteur, { metier: "technicien de maintenance" })).map((n) => n.id)).toContain(id);
  });

  it("la base refuse une note qui prétend avoir des sources sans en citer aucune", async () => {
    const { error } = await concepteur.from("veille_notes").insert({ flux: "metiers", titre: "TEST veille sans source" });
    expect(error?.message).toContain("au moins une source");
  });

  it("la base refuse une URL qui n'est pas http(s)", async () => {
    const { error } = await concepteur.rpc("enregistrer_note_veille", {
      p_note: { flux: "metiers", titre: "TEST veille URL" },
      p_sources: [{ fait: "Fait", url: "ftp://exemple.fr/x" }],
    });
    expect(error).not.toBeNull();
    expect((await listerNotes(concepteur, { q: "TEST veille URL" })).length).toBe(0);
  });
});

describe("droits", () => {
  it("le lecteur lit la veille mais ne peut ni écrire ni lancer", async () => {
    expect((await listerNotes(lecteur)).length).toBeGreaterThan(0);
    const { error } = await lecteur.rpc("enregistrer_note_veille", {
      p_note: { flux: "metiers", titre: "TEST veille lecteur" },
      p_sources: [{ fait: "Fait", url: A }],
    });
    expect(error).not.toBeNull();
    const exec = await lecteur.from("veille_executions").insert({ declencheur: "manuel", flux: "metiers" }).select();
    expect(exec.error).not.toBeNull();
  });

  it("le formateur ne voit ni les notes ni les exécutions", async () => {
    expect((await formateur.from("veille_notes").select("id")).data).toHaveLength(0);
    expect((await formateur.from("veille_executions").select("id")).data).toHaveLength(0);
  });
});
