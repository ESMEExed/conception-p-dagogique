// Module e-learning contre la base locale : création à partir du déroulé (copie, original
// intact), droits par rôle, garde-fous de validation, notifications.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { instantaneDe, planRetour, type Instantane } from "@/lib/elearning/editeur";
import { anonyme as clientAnonyme, connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { chargerElearning, creerElearning, creerElearningSimple, ecrireTransposition, listerElearnings } from "@/lib/elearning/donnees";
import { NOM_VALIDATION_SIMPLE } from "@/lib/elearning/simple";
import { fusionnerTransposition, lireReglages, sequencesDuDeroule } from "@/lib/elearning/regles";
import { chargerCoursLecteur, chargerEcrans, chargerEcransProduits, relaisInterrompu } from "@/lib/elearning/donnees";
import { poursuivreProduction, type AppelActivites } from "@/lib/elearning/redaction-production";
import { poursuivreStoryboard, type AppelsStoryboard } from "@/lib/elearning/redaction-storyboard";
import { storyboardSimule } from "./fixtures/storyboard";
import { executerRelecture } from "@/lib/elearning/redaction-relecture";
import { documentElearning } from "@/lib/elearning/documents-serveur";
import { checkElearningQuality, createElearningFromProgramme, getElearning, updateElearningScreen } from "@/lib/mcp/elearning";
import type { Identite } from "@/lib/mcp/jetons";
import type { ContenuEcran } from "@/lib/elearning/storyboard";
import { ACTIVITES, activitesSimulees } from "./fixtures/activites";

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

describe("storyboard : rédaction relayée module par module", () => {
  const appels = (appelsEcrans: number[]): AppelsStoryboard => ({
    scenario: async (src) => ({ sortie: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).scenario, modele: "simule" }),
    ecrans: async (src, _sb, n) => {
      appelsEcrans.push(n);
      return { ecrans: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).ecrans[n - 1], modele: "simule" };
    },
  });
  const lancer = async () => {
    const debut = new Date().toISOString();
    await concepteur.from("elearnings").update({ generation: { tache: "storyboard", libelle: "Rédaction du storyboard", statut: "en_cours", par: idConcepteur, debut } }).eq("id", elearningId);
    return debut;
  };
  const o = (budgetMs: number, n: number[]) => ({ modele: "simule", budgetMs, appels: appels(n), messageErreur: (e: unknown) => String(e) });

  it("scénario, puis un module par appel ; passe la main quand le budget est dépassé ; écrans lisibles par le lecteur", async () => {
    const n: number[] = [];
    const lancement = await lancer();
    expect(await poursuivreStoryboard(concepteur, elearningId, lancement, o(0, n))).toEqual({ reste: true }); // budget épuisé : rien fait
    expect(await poursuivreStoryboard(concepteur, elearningId, lancement, o(60_000, n))).toEqual({ reste: false });
    expect(n).toEqual([1, 2]);
    const c = (await chargerElearning(concepteur, elearningId))!;
    expect(c.e.storyboard).toMatchObject({ lancement, ecrits: 2, modele: "simule", fil_rouge: { titre: "Le marché de la métropole (cas fictif)" } });
    expect(c.e.generation).toMatchObject({ statut: "pret", tache: "storyboard" });
    const ecrans = await chargerEcrans(lecteur, elearningId);
    expect(ecrans.length).toBeGreaterThan(8);
    expect(ecrans[0]).toMatchObject({ module: 1, ordre: 1, modifie_main: false, a_verifier: [{ texte: "Délai légal minimal de remise des offres" }] });
    const { data } = await lecteur.from("elearning_ecrans").update({ modifie_main: true }).eq("elearning_id", elearningId).select("id");
    expect(data).toHaveLength(0);
    const { data: notif } = await concepteur.from("notifications").select("titre").gte("created_at", debut).eq("titre", "Rédaction du storyboard prête");
    expect(notif).toHaveLength(1);
  });

  it("une relance remplace tout ; un relais d'un ancien lancement s'arrête sans rien écrire", async () => {
    const avant = await chargerEcrans(concepteur, elearningId);
    const ancien = (await chargerElearning(concepteur, elearningId))!.e.storyboard.lancement!;
    const n: number[] = [];
    const lancement = await lancer();
    expect(await poursuivreStoryboard(concepteur, elearningId, ancien, o(60_000, n))).toEqual({ reste: false });
    expect(n).toEqual([]);
    await poursuivreStoryboard(concepteur, elearningId, lancement, o(60_000, n));
    const apres = await chargerEcrans(concepteur, elearningId);
    expect(apres).toHaveLength(avant.length);
    expect(apres.some((e) => avant.some((a) => a.id === e.id))).toBe(false);
  });

  it("reprise d'une rédaction interrompue : scénario et modules écrits gardés, seuls les suivants sont rédigés", async () => {
    const lancement = await lancer();
    const vus: number[] = [];
    const coupe = appels(vus);
    await poursuivreStoryboard(concepteur, elearningId, lancement, {
      ...o(60_000, []),
      appels: { ...coupe, ecrans: async (src, sb, n) => { if (n === 2) throw new Error("Relais coupé"); return coupe.ecrans(src, sb, n, "simule"); } },
    });
    const avant = (await chargerElearning(concepteur, elearningId))!.e;
    expect(avant.storyboard).toMatchObject({ lancement, ecrits: 1 });
    expect(avant.generation).toMatchObject({ statut: "echec" });
    const module1 = (await chargerEcrans(concepteur, elearningId)).map((e) => e.id);

    // Reprise : même lancement que la rédaction d'origine (comme le bouton « Reprendre la rédaction »)
    await concepteur.from("elearnings").update({ generation: { ...avant.generation, statut: "en_cours", debut: lancement, maj: new Date().toISOString() } }).eq("id", elearningId);
    let scenarios = 0;
    const n: number[] = [];
    const a = appels(n);
    expect(await poursuivreStoryboard(concepteur, elearningId, lancement, { ...o(60_000, n), appels: { ...a, scenario: async (src, m) => { scenarios++; return a.scenario(src, m); } } })).toEqual({ reste: false });
    expect(scenarios).toBe(0);
    expect(n).toEqual([2]);
    const apres = await chargerElearning(concepteur, elearningId);
    expect(apres!.e.storyboard).toMatchObject({ lancement, ecrits: 2, fil_rouge: avant.storyboard.fil_rouge });
    expect(apres!.e.generation).toMatchObject({ statut: "pret" });
    const ecrans = await chargerEcrans(concepteur, elearningId);
    expect(ecrans.filter((e) => e.module === 1).map((e) => e.id)).toEqual(module1);
    expect(ecrans.some((e) => e.module === 2)).toBe(true);
  });

  it("un relais refusé met la tâche en échec avec la marche à suivre ; sans effet sur une autre tâche", async () => {
    const lancement = await lancer();
    await relaisInterrompu(concepteur, elearningId, "2000-01-01T00:00:00.000Z", "storyboard", "réponse 401");
    expect((await chargerElearning(concepteur, elearningId))!.e.generation).toMatchObject({ statut: "en_cours" });
    await relaisInterrompu(concepteur, elearningId, lancement, "storyboard", "réponse 401");
    const g = (await chargerElearning(concepteur, elearningId))!.e.generation!;
    expect(g).toMatchObject({ statut: "echec", debut: lancement });
    expect(g.message).toContain("Reprendre la rédaction");
    expect(g.message).toContain("401");
  });

  it("un échec de l'IA est enregistré (et notifié), sans relais", async () => {
    const lancement = await lancer();
    const r = await poursuivreStoryboard(concepteur, elearningId, lancement, {
      ...o(60_000, []),
      appels: { scenario: async () => { throw new Error("Délai dépassé"); }, ecrans: async () => ({ ecrans: [], modele: "" }) },
    });
    expect(r).toEqual({ reste: false });
    const g = (await chargerElearning(concepteur, elearningId))!.e.generation!;
    expect(g).toMatchObject({ statut: "echec" });
    expect(g.message).toContain("Délai dépassé");
  });
});

describe("production : activités jouables, module par module", () => {
  const lancerProduction = async (file: number[]) => {
    const d = new Date().toISOString();
    await concepteur.from("elearnings").update({ generation: { tache: "production", libelle: "Production des activités", statut: "en_cours", par: idConcepteur, debut: d, file, total: file.length } }).eq("id", elearningId);
    return d;
  };
  const appel = (vus: number[]): AppelActivites => async (_s, _sb, n, ecrans) => {
    vus.push(n);
    return { activites: activitesSimulees(n, ecrans.map((e) => e.ordre)), modele: "simule" };
  };
  const o = (budgetMs: number, vus: number[]) => ({ modele: "simule", budgetMs, appel: appel(vus), messageErreur: (e: unknown) => String(e) });

  beforeAll(async () => {
    // Storyboard complet et propre (le test d'échec précédent l'a laissé en échec)
    const lancement = new Date().toISOString();
    await concepteur.from("elearnings").update({ generation: { tache: "storyboard", libelle: "Rédaction du storyboard", statut: "en_cours", par: idConcepteur, debut: lancement } }).eq("id", elearningId);
    await poursuivreStoryboard(concepteur, elearningId, lancement, {
      modele: "simule", budgetMs: 60_000, messageErreur: String,
      appels: {
        scenario: async (src) => ({ sortie: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).scenario, modele: "simule" }),
        ecrans: async (src, _sb, n) => ({ ecrans: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).ecrans[n - 1], modele: "simule" }),
      },
    });
  });

  it("un module par appel ; passe la main ; écrit les activités ; notifie", async () => {
    const vus: number[] = [];
    const lancement = await lancerProduction([1, 2]);
    expect(await poursuivreProduction(concepteur, elearningId, lancement, o(0, vus))).toEqual({ reste: true });
    expect(await poursuivreProduction(concepteur, elearningId, lancement, o(60_000, vus))).toEqual({ reste: false });
    expect(vus).toEqual([1, 2]);
    const ecrans = await chargerEcransProduits(lecteur, elearningId);
    expect(ecrans.every((e) => e.activite)).toBe(true);
    expect((ecrans[0].activite as { genre: string }).genre).toBe("branches");
    expect((await chargerElearning(concepteur, elearningId))!.e.generation).toMatchObject({ statut: "pret", file: [] });
    const { data: notif } = await concepteur.from("notifications").select("titre").gte("created_at", debut).eq("titre", "Production des activités prête");
    expect(notif).toHaveLength(1);
  });

  it("une activité corrigée à la main n'est jamais remplacée", async () => {
    const [premier] = await chargerEcransProduits(concepteur, elearningId);
    const { error } = await concepteur.from("elearning_ecrans").update({ activite: { genre: "information", points_cles: ["À la main"], a_retenir: "" }, activite_modifiee: true }).eq("id", premier.id);
    expect(error).toBeNull();
    const lancement = await lancerProduction([1]);
    await poursuivreProduction(concepteur, elearningId, lancement, {
      ...o(60_000, []),
      appel: async (_s, _sb, n, ecrans) => {
        expect(ecrans.some((e) => e.ordre === premier.ordre)).toBe(false);
        return { activites: [{ ordre: premier.ordre, activite: activitesSimulees(n, [1])[0].activite }, ...activitesSimulees(n, ecrans.map((e) => e.ordre))], modele: "simule" };
      },
    });
    const apres = (await chargerEcransProduits(concepteur, elearningId)).find((e) => e.id === premier.id)!;
    expect(apres.activite).toMatchObject({ points_cles: ["À la main"] });
  });

  it("le lecteur reçoit le cours complet avec les mentions légales ; aucune donnée personnelle", async () => {
    const cours = (await chargerCoursLecteur(lecteur, elearningId, { apercu: true }))!;
    expect(cours.modules).toHaveLength(2);
    expect(cours.modules[0].ecrans[0].ident).toBe("M1-E1");
    expect(cours.mentions).toMatchObject({ referente_handicap: "Aude Bosvieux", nda: "11941432494" });
    expect(cours.mentions.nda_mention).toContain("ne vaut pas agrément de l");
    expect(cours.seuil).toBe(80);
    expect(JSON.stringify(cours)).not.toMatch(/@esme-forge\.test/);
  });

  it("un échec est enregistré, sans relais ; un ancien lancement s'arrête", async () => {
    const ancien = await lancerProduction([2]);
    const lancement = await lancerProduction([2]);
    const vus: number[] = [];
    expect(await poursuivreProduction(concepteur, elearningId, ancien, o(60_000, vus))).toEqual({ reste: false });
    expect(vus).toEqual([]);
    const r = await poursuivreProduction(concepteur, elearningId, lancement, { ...o(60_000, []), appel: async () => ({ activites: [], modele: "simule" }) });
    expect(r).toEqual({ reste: false });
    const g = (await chargerElearning(concepteur, elearningId))!.e.generation!;
    expect(g).toMatchObject({ statut: "echec" });
    expect(g.message).toContain("Aucune activité utilisable pour le module 2");
  });
});

describe("éditeur : commentaires, propositions, versions, aperçus protégés", () => {
  it("toute personne qui lit le module commente ; chacun gère les siens, l'équipe tous", async () => {
    const [ecran] = await chargerEcransProduits(concepteur, elearningId);
    const idLecteur = (await lecteur.auth.getUser()).data.user!.id;
    const { data: c, error } = await lecteur.from("elearning_commentaires").insert({ elearning_id: elearningId, ecran_id: ecran.id, contenu: "Feedback trop long", auteur: idLecteur }).select("id").single();
    expect(error).toBeNull();
    // Au nom d'un autre : refusé
    const usurpe = await lecteur.from("elearning_commentaires").insert({ elearning_id: elearningId, ecran_id: ecran.id, contenu: "x", auteur: idConcepteur });
    expect(usurpe.error).not.toBeNull();
    const { data: autre } = await concepteur.from("elearning_commentaires").insert({ elearning_id: elearningId, ecran_id: ecran.id, contenu: "Vu", auteur: idConcepteur }).select("id").single();
    // Le lecteur ne supprime pas celui du concepteur ; le concepteur (équipe) résout celui du lecteur
    const { data: supprime } = await lecteur.from("elearning_commentaires").delete().eq("id", autre!.id).select("id");
    expect(supprime).toEqual([]);
    const { data: resolu } = await concepteur.from("elearning_commentaires").update({ resolu: true }).eq("id", c!.id).select("resolu");
    expect(resolu).toEqual([{ resolu: true }]);
    // Le formateur attribué à la formation (plus haut) voit les commentaires du module
    const { data: vus } = await formateur.from("elearning_commentaires").select("id").eq("elearning_id", elearningId);
    expect(vus).toHaveLength(2);
  });

  it("le lecteur ne propose ni n'enregistre de version ; le concepteur revient à une version", async () => {
    const ecrans = await chargerEcransProduits(concepteur, elearningId);
    const p = await lecteur.from("elearning_propositions").insert({ ecran_id: ecrans[0].id, action: "reecrire", avant: {}, apres: {} });
    expect(p.error).not.toBeNull();
    const { data: e } = await concepteur.from("elearnings").select("storyboard").eq("id", elearningId).single();
    const inst = instantaneDe(e!.storyboard, ecrans);
    expect((await lecteur.from("elearning_versions").insert({ elearning_id: elearningId, numero: 900, snapshot: inst })).error).not.toBeNull();
    expect((await concepteur.from("elearning_versions").insert({ elearning_id: elearningId, numero: 900, snapshot: inst, motif: "Test" })).error).toBeNull();

    // Changements après la version : un écran supprimé, un ajouté, une activité modifiée
    await concepteur.from("elearning_ecrans").delete().eq("id", ecrans[1].id);
    const { data: ajout } = await concepteur.from("elearning_ecrans").insert({ elearning_id: elearningId, module: 1, ordre: 99, contenu: ecrans[0].contenu }).select("id").single();
    await concepteur.from("elearning_ecrans").update({ activite: { genre: "information", points_cles: ["Changé"], a_retenir: "" } }).eq("id", ecrans[2].id);

    // Retour (même enchaînement que l'action « Revenir à cette version »)
    const { data: v } = await concepteur.from("elearning_versions").select("snapshot").eq("elearning_id", elearningId).eq("numero", 900).single();
    const actuels = (await chargerEcransProduits(concepteur, elearningId)).map((x) => x.id);
    const { supprimer, ecrire } = planRetour(actuels, v!.snapshot as Instantane);
    expect(supprimer).toEqual([ajout!.id]);
    expect((await concepteur.from("elearning_ecrans").delete().in("id", supprimer)).error).toBeNull();
    expect((await concepteur.from("elearning_ecrans").upsert(ecrire.map((x) => ({ ...x, elearning_id: elearningId })))).error).toBeNull();
    const apres = await chargerEcransProduits(concepteur, elearningId);
    expect(apres.map((x) => [x.id, x.module, x.ordre])).toEqual(ecrans.map((x) => [x.id, x.module, x.ordre]));
    expect(apres[2].activite).toEqual(ecrans[2].activite);
  });

  it("liens d'aperçu : réservés à l'équipe ; invisibles sans compte", async () => {
    const lien = { elearning_id: elearningId, jeton_hash: `test-${Date.now()}`, expire_le: new Date(Date.now() + 86400_000).toISOString() };
    expect((await lecteur.from("elearning_apercus").insert(lien)).error).not.toBeNull();
    expect((await concepteur.from("elearning_apercus").insert(lien)).error).toBeNull();
    const { data: vusLecteur } = await lecteur.from("elearning_apercus").select("id").eq("elearning_id", elearningId);
    expect(vusLecteur).toEqual([]);
    const { data: vusAnonyme } = await clientAnonyme().from("elearning_apercus").select("id");
    expect(vusAnonyme ?? []).toEqual([]);
  });
});

describe("contrôle qualité, relecture critique et médias", () => {
  const validation = { par: "00000000-0000-4000-8000-000000000000", nom: "Test", le: new Date().toISOString() };
  const relectureSimulee = {
    synthese: "Module solide ; resserrer l’éclairage.",
    dehaene: (["attention", "engagement", "retour", "consolidation"] as const).map((pilier) => ({ pilier, note: 3, constat: "c", a_ameliorer: "" })),
    alignement: { constat: "Aligné.", ecarts: [] },
    signature: (["maitrise", "terrain", "operationnalite", "learning_by_doing", "action_analyse", "impact_durable"] as const).map((principe) => ({ principe, respecte: true, constat: "c" })),
    point_de_vue_metier: "m", point_de_vue_formateur: "f",
    test_interet: { verdict: "oui" as const, justification: "j" }, test_difference: { verdict: "oui" as const, justification: "j" },
    remarques: [{ ecran: "m1-e2", gravite: "majeure" as const, remarque: "Feedback trop court", proposition: "Expliquer la conséquence" }],
  };

  it("relecture : un appel séparé, résultat vérifié et enregistré ; notifiée ; un ancien lancement ne fait rien", async () => {
    const lancer = async () => {
      const d = new Date().toISOString();
      await concepteur.from("elearnings").update({ generation: { tache: "relecture", libelle: "Relecture critique", statut: "en_cours", par: idConcepteur, debut: d, maj: d } }).eq("id", elearningId);
      return d;
    };
    const ancien = await lancer();
    const lancement = await lancer();
    let appels = 0;
    const o = { modele: "simule", nom: "Concepteur Test", messageErreur: String, appel: async (_s: unknown, message: string) => { appels++; expect(message).toContain("[M1-E1]"); return { relecture: relectureSimulee, modele: "simule" }; } };
    await executerRelecture(concepteur, elearningId, ancien, o);
    expect(appels).toBe(0);
    await executerRelecture(concepteur, elearningId, lancement, o);
    expect(appels).toBe(1);
    const e = (await chargerElearning(concepteur, elearningId))!.e;
    expect(e.generation).toMatchObject({ tache: "relecture", statut: "pret" });
    expect(e.relecture).toMatchObject({ modele: "simule", par: "Concepteur Test", synthese: relectureSimulee.synthese });
    expect(e.relecture!.remarques[0].ecran).toBe("M1-E2");
    const { data: notif } = await concepteur.from("notifications").select("titre").gte("created_at", debut).eq("titre", "Relecture critique prête");
    expect(notif).toHaveLength(1);
  });

  it("toute modification d'un écran retire la validation du contrôle et repasse le module en brouillon", async () => {
    expect((await concepteur.from("elearnings").update({ validations: { storyboard: validation, controle: validation }, statut: "valide" }).eq("id", elearningId)).error).toBeNull();
    const [x] = await chargerEcransProduits(concepteur, elearningId);
    expect((await concepteur.from("elearning_ecrans").update({ modifie_main: true }).eq("id", x.id)).error).toBeNull();
    const e = (await chargerElearning(concepteur, elearningId))!.e;
    expect(e.validations.controle).toBeUndefined();
    expect(e.validations.storyboard).toBeDefined();
    expect(e.statut).toBe("brouillon");
  });

  it("formateur attribué : peut faire tomber la validation en modifiant un écran, jamais en ajouter une", async () => {
    await concepteur.from("elearnings").update({ validations: { ...(await chargerElearning(concepteur, elearningId))!.e.validations, controle: validation }, statut: "valide" }).eq("id", elearningId);
    // Module validé : le formateur ne modifie plus les écrans…
    const [x] = await chargerEcransProduits(concepteur, elearningId);
    expect((await formateur.from("elearning_ecrans").update({ modifie_main: true }).eq("id", x.id).select("id")).data).toHaveLength(0);
    await concepteur.from("elearnings").update({ statut: "brouillon" }).eq("id", elearningId);
    // … une fois revenu en brouillon (contrôle toujours validé), sa modification retire la validation.
    expect((await formateur.from("elearning_ecrans").update({ modifie_main: true }).eq("id", x.id).select("id")).data).toHaveLength(1);
    const e = (await chargerElearning(concepteur, elearningId))!.e;
    expect(e.validations.controle).toBeUndefined();
    const { error } = await formateur.from("elearnings").update({ validations: { ...e.validations, controle: validation } }).eq("id", elearningId);
    expect(error?.message).toMatch(/Seuls l'administration et les concepteurs/);
  });

  it("médias : dépôt par qui modifie le module ; lecture par qui le lit ; rien pour un compte étranger", async () => {
    const chemin = `${elearningId}/m1-e1-test.mp3`;
    const octets = new Uint8Array([73, 68, 51, 3]);
    expect((await lecteur.storage.from("elearning-medias").upload(chemin, octets, { contentType: "audio/mpeg" })).error).not.toBeNull();
    expect((await concepteur.storage.from("elearning-medias").upload(chemin, octets, { contentType: "audio/mpeg", upsert: true })).error).toBeNull();
    expect((await concepteur.storage.from("elearning-medias").upload(`${elearningId}/x.exe`, octets, { contentType: "application/x-msdownload" })).error).not.toBeNull();
    const { data } = await lecteur.storage.from("elearning-medias").download(chemin);
    expect(new Uint8Array(await data!.arrayBuffer())).toEqual(octets);
    expect((await clientAnonyme().storage.from("elearning-medias").download(chemin)).data).toBeNull();
    expect((await lecteur.storage.from("elearning-medias").remove([chemin])).data ?? []).toEqual([]);
    expect((await concepteur.storage.from("elearning-medias").remove([chemin])).error).toBeNull();
    expect((await lecteur.storage.from("elearning-medias").download(chemin)).data).toBeNull();
  });
});

describe("documents d'accompagnement et outils MCP (étape 7)", () => {
  const identite = (role: "concepteur" | "lecteur", profilId: string): Identite => ({ jetonId: "test", profilId, email: "", nom: "Test", role });
  let idLecteur: string;
  let reglageAvant: unknown;

  beforeAll(async () => {
    idLecteur = (await lecteur.auth.getUser()).data.user!.id;
    reglageAvant = (await service.from("reglages").select("valeur").eq("cle", "elearning").single()).data!.valeur;
    // Storyboard validé, aucune tâche en cours, assistance vide : état de départ connu
    await service.from("elearnings").update({
      validations: { storyboard: { par: idConcepteur, nom: "Test", le: new Date().toISOString() } }, generation: null, assistance: {},
    }).eq("id", elearningId);
  });
  afterAll(async () => {
    await service.from("reglages").update({ valeur: reglageAvant }).eq("cle", "elearning");
  });

  it("module masqué : les outils MCP refusent", async () => {
    await service.from("reglages").update({ valeur: { ...(reglageAvant as object), visibilite: "masque" } }).eq("cle", "elearning");
    await expect(getElearning(concepteur, identite("concepteur", idConcepteur), { id: elearningId })).rejects.toThrow(/pas ouvert à ce compte/);
    await service.from("reglages").update({ valeur: { ...(reglageAvant as object), visibilite: "tous" } }).eq("cle", "elearning");
  });

  it("get_elearning : résumé des écrans, contenu complet d'un écran sur demande", async () => {
    const r = await getElearning(lecteur, identite("lecteur", idLecteur), { id: elearningId });
    expect(r.nombre_ecrans).toBeGreaterThan(4);
    expect(r.ecrans[0]).toMatchObject({ ident: "M1-E1", activite_produite: true });
    expect(r.ecrans[0]).not.toHaveProperty("contenu");
    expect(r.scenario.modules).toHaveLength(2);
    const un = await getElearning(lecteur, identite("lecteur", idLecteur), { id: elearningId, ecran: "m1-e1" });
    expect(un.ecrans).toHaveLength(1);
    expect(un.ecrans[0]).toHaveProperty("contenu.titre");
    expect(un.ecrans[0]).toHaveProperty("activite.genre");
    await expect(getElearning(lecteur, identite("lecteur", idLecteur), { id: elearningId, ecran: "M9-E9" })).rejects.toThrow(/introuvable/);
  });

  it("update_elearning_screen : droits, champs permis après validation, activité vérifiée, journal", async () => {
    await expect(updateElearningScreen(lecteur, identite("lecteur", idLecteur), { id: elearningId, ecran: "M2-E3", contenu: { titre: "x" } })).rejects.toThrow(/ne peut pas modifier/);
    await expect(updateElearningScreen(concepteur, identite("concepteur", idConcepteur), { id: elearningId, ecran: "M2-E3", contenu: { intention: "x" } })).rejects.toThrow(/seuls le titre, l’évaluation et le contenu/);
    await expect(updateElearningScreen(concepteur, identite("concepteur", idConcepteur), { id: elearningId, ecran: "M2-E3", contenu: { evaluation: "excellente" } as unknown as Partial<ContenuEcran> })).rejects.toThrow(/Écran invalide : evaluation/);
    await expect(updateElearningScreen(concepteur, identite("concepteur", idConcepteur), { id: elearningId, ecran: "M2-E3", activite: { genre: "cours" } })).rejects.toThrow(/Activité invalide/);
    const r = await updateElearningScreen(concepteur, identite("concepteur", idConcepteur), {
      id: elearningId, ecran: "M2-E3", contenu: { titre: "Ce que regarde un expert (cours)" }, activite: ACTIVITES.cours as Record<string, unknown>,
    });
    expect(r.enregistre).toEqual(["titre", "activite"]);
    const { data: e } = await service.from("elearning_ecrans").select("contenu, modifie_main, activite, activite_modifiee").eq("elearning_id", elearningId).eq("module", 2).eq("ordre", 3).single();
    expect(e).toMatchObject({ modifie_main: true, activite_modifiee: true, contenu: { titre: "Ce que regarde un expert (cours)" }, activite: { genre: "cours" } });
    const { data: j } = await service.from("audit_log").select("details").eq("action", "modification_ecran_elearning").eq("objet_id", elearningId);
    expect(j!.at(-1)!.details).toMatchObject({ via: "mcp", ecran: "M2-E3", activite: true });
  });

  it("check_elearning_quality : rubriques et points, sans rien valider", async () => {
    const r = await checkElearningQuality(lecteur, identite("lecteur", idLecteur), { id: elearningId });
    expect(r.rubriques.length).toBeGreaterThan(3);
    expect(typeof r.bloquants).toBe("number");
    expect(r.pret_a_valider).toBe(r.bloquants === 0);
    expect((await chargerElearning(concepteur, elearningId))!.e.validations.controle).toBeUndefined();
  });

  it("create_elearning_from_programme : réservé à l'équipe ; crée une seconde déclinaison", async () => {
    await expect(createElearningFromProgramme(lecteur, identite("lecteur", idLecteur), { id: programmeId })).rejects.toThrow(/réservé/);
    const r = await createElearningFromProgramme(concepteur, identite("concepteur", idConcepteur), { id: programmeId });
    expect(r.id).not.toBe(elearningId);
    expect(r.lien).toMatch(new RegExp(`/elearning/${r.id}$`));
    await service.from("elearnings").delete().eq("id", r.id);
  });

  it("documents : storyboard Word, fiche à distance refusée sans assistance, Queoval, capsules, guide", async () => {
    const sb = await documentElearning(lecteur, elearningId, "storyboard");
    expect(sb.mime).toMatch(/wordprocessingml/);
    expect(Buffer.from(sb.octets).subarray(0, 2).toString()).toBe("PK");
    await expect(documentElearning(lecteur, elearningId, "fiche-distance")).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/carte Assistance/) });
    await service.from("elearnings").update({ assistance: { technique: "Service informatique", pedagogique: "Formatrice référente", delai: "48 h ouvrées" } }).eq("id", elearningId);
    const fiche = await documentElearning(lecteur, elearningId, "fiche-distance");
    expect(fiche.nom).toMatch(/Fiche formation a distance$/);
    const q = await documentElearning(lecteur, elearningId, "queoval");
    expect(q.mime).toMatch(/spreadsheetml/);
    for (const d of ["ancrage", "guide"] as const) expect((await documentElearning(lecteur, elearningId, d)).octets.byteLength).toBeGreaterThan(3000);
    await expect(documentElearning(lecteur, "00000000-0000-4000-8000-000000000000", "guide")).rejects.toMatchObject({ status: 404 });
  });
});

describe("mode simple : plan, écrans puis activités sans étape à valider", () => {
  let simpleId: string;
  afterAll(async () => { if (simpleId) await service.from("elearnings").delete().eq("id", simpleId); });

  it("création à partir du déroulé : format 100 %, transposition validée d'office, séquences des modules en e-learning", async () => {
    simpleId = await creerElearningSimple(concepteur, programmeId, { type: "deroule" }, { id: idConcepteur, nom: "Concepteur" });
    const c = (await chargerElearning(concepteur, simpleId))!;
    expect(c.e).toMatchObject({ format: "integral", etape: "storyboard", reglages: { mode: "simple", source: { type: "deroule" } } });
    expect(c.e.validations.transposition).toMatchObject({ par: idConcepteur, nom: NOM_VALIDATION_SIMPLE });
    expect(c.e.validations.storyboard).toBeUndefined();
    const modules = c.lignes.filter((l) => l.decision === "elearning");
    expect(modules.length).toBeGreaterThan(2);
    expect(c.lignes.find((l) => l.bloc_titre.startsWith("JOUR J"))?.decision).toBe("presentiel");
  });

  it("enchaîne : plan (modèle de conception), écrans (modèle courant), puis production ; le contrôle reste à valider", async () => {
    const lancement = new Date().toISOString();
    await concepteur.from("elearnings").update({ generation: { tache: "storyboard", libelle: "Création du module", statut: "en_cours", par: idConcepteur, debut: lancement } }).eq("id", simpleId);
    const modeles: string[] = [];
    const r = await poursuivreStoryboard(concepteur, simpleId, lancement, {
      modele: "conception", modeleEcrans: "courant", budgetMs: 60_000, messageErreur: String,
      appels: {
        scenario: async (src, m) => {
          modeles.push(m);
          expect(src.simple).toEqual({ origine: "deroule" });
          return { sortie: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).scenario, modele: m };
        },
        ecrans: async (src, _sb, n, m) => {
          modeles.push(m);
          return { ecrans: storyboardSimule(src.lignes.map((l) => l.ordre), src.objectifs.length).ecrans[n - 1], modele: m };
        },
      },
    });
    expect(r).toEqual({ reste: false, suite: "production" });
    expect(modeles).toEqual(["conception", "courant", "courant"]);
    let c = (await chargerElearning(concepteur, simpleId))!;
    expect(c.e).toMatchObject({ etape: "production", generation: { tache: "production", statut: "en_cours", debut: lancement, file: [1, 2], total: 2 } });
    expect(c.e.validations.storyboard).toMatchObject({ nom: NOM_VALIDATION_SIMPLE });
    const { data: notif } = await concepteur.from("notifications").select("titre").gte("created_at", lancement).like("lien", `/elearning/${simpleId}%`);
    expect(notif).toHaveLength(0); // pas de « prêt » avant la fin des activités

    expect(await poursuivreProduction(concepteur, simpleId, lancement, {
      modele: "courant", budgetMs: 60_000, messageErreur: String,
      appel: async (_s, _sb, n, ecrans) => ({ activites: activitesSimulees(n, ecrans.map((e) => e.ordre)), modele: "courant" }),
    })).toEqual({ reste: false });
    c = (await chargerElearning(concepteur, simpleId))!;
    expect(c.e.generation).toMatchObject({ statut: "pret", libelle: "Création du module" });
    expect(c.e.validations.controle).toBeUndefined();
    expect((await chargerEcransProduits(concepteur, simpleId)).every((e) => e.activite)).toBe(true);
  });
});
