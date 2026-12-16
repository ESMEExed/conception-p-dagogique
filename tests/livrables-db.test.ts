// Support de cours, fiche mémo et exercices contre la base locale, avec un modèle simulé :
// plan tiré du déroulé, rédaction partie par partie avec verrou, reprise, échec, droits,
// fichiers déposés dans le stockage, suppression d'une formation.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { aReprendre, chargerLivrables, interrompue, ouvrirLivrables, poursuivreLivrables, VERROU_MS } from "@/lib/livrables/livrables";
import { cheminFichier } from "@/lib/livrables/fichiers";
import type { AppelPartie } from "@/lib/ia/generer-livrable";
import type { PartieSupport } from "@/lib/livrables/schemas";
import { supportVersPptx } from "@/lib/export/support-pptx";
import { MEMO, PARTIE_EXERCICES, PARTIE_SUPPORT } from "./fixtures/livrables";

let admin: SupabaseClient, concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
let idConcepteur: string, programmeId: string;
const appels: Parameters<AppelPartie>[0][] = [];

const simule: AppelPartie = async (d) => {
  appels.push(d);
  const partie = d.type === "support" ? PARTIE_SUPPORT : d.type === "memo" ? MEMO : PARTIE_EXERCICES;
  return { partie, modele: `${d.modele}-simulé`, usage: { entree: 1000, sortie: 500, cache_lu: 800, cache_ecrit: 0 } };
};
const options = { modele: "claude-opus-5-5", appel: simule, budgetMs: 60_000, messageErreur: (e: unknown) => (e instanceof Error ? e.message : "erreur") };

beforeAll(async () => {
  [admin, concepteur, lecteur, formateur] = await Promise.all(["admin", "concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
  idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, { ...FICHE_IA_300, duree_jours: 1, titre: "TEST LIVRABLES Exploitez l’IA générative" }, {
    auteur: idConcepteur, origine: "libre", motif: "Test livrables",
  });
});

afterAll(async () => {
  const { data } = await service.from("programmes").select("id").like("titre", "TEST LIVRABLES%");
  for (const p of data ?? []) {
    const { data: f } = await service.storage.from("livrables").list(p.id);
    if (f?.length) await service.storage.from("livrables").remove(f.map((x) => `${p.id}/${x.name}`));
  }
  await service.from("programmes").delete().like("titre", "TEST LIVRABLES%");
});

describe("génération des livrables", () => {
  it("établit le plan à partir du déroulé : une partie par module, longueur selon la durée", async () => {
    await ouvrirLivrables(concepteur, programmeId, ["support", "memo"], idConcepteur);
    const l = await chargerLivrables(concepteur, programmeId);
    expect(l.support!.statut).toBe("en_redaction");
    expect(l.support!.plan).toHaveLength(2); // une journée = deux demi-journées
    expect(l.support!.plan.every((m) => m.duree_heures === 3.5 && m.cible === 32)).toBe(true);
    expect(l.memo!.plan).toHaveLength(1);
    expect(l.support!.parties).toEqual([]);
  });

  it("rédige partie par partie, avec la formation en cache, jusqu'au livrable prêt", async () => {
    const { reste } = await poursuivreLivrables(concepteur, programmeId, options);
    expect(reste).toBe(false);
    expect(appels.map((a) => a.type)).toEqual(["support", "support", "memo"]);
    // Contexte de la formation en cache, consigne de la partie après
    expect(appels[0].contenu[0].cache_control).toEqual({ type: "ephemeral" });
    expect(appels[0].contenu[0].text).toContain(FICHE_IA_300.objectif_general);
    expect(appels[1].contenu[1].text).toContain("module 2 sur 2");
    expect(appels[1].contenu[1].text).toContain("32 diapositives");
    expect(appels[0].system[0].text).toContain("argent public");
    const l = await chargerLivrables(concepteur, programmeId);
    expect(l.support!.statut).toBe("pret");
    expect(l.support!.parties).toHaveLength(2);
    expect(l.support!.verrou_jusqua).toBeNull();
    expect(l.support!.usage.sortie).toBe(1000);
    expect(l.memo!.statut).toBe("pret");
  });

  it("produit une présentation PowerPoint relisible avec notes du formateur", async () => {
    const l = await chargerLivrables(concepteur, programmeId);
    const octets = await supportVersPptx({
      titre: FICHE_IA_300.titre, reference: "IA 300", duree_jours: 1, plan: l.support!.plan, parties: l.support!.parties as PartieSupport[],
      mentions: { contact: "Nous contacter : executive-education@esme.fr", referente_handicap: "Aude Bosvieux", contact_handicap: "aude.bosvieux@esme.fr", nda: "11941432494", nda_mention: "Cet enregistrement ne vaut pas agrément de l'État" },
    });
    const zip = await JSZip.loadAsync(octets);
    const diapos = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    // couverture + sommaire + 2 × (intercalaire + 7 diapositives) + clôture
    expect(diapos).toHaveLength(3 + 2 * 8);
    expect(Object.keys(zip.files).filter((n) => /notesSlide\d+\.xml$/.test(n)).length).toBeGreaterThanOrEqual(14);
    const tout = (await Promise.all(diapos.map((n) => zip.file(n)!.async("string")))).join("");
    expect(tout).toContain("Cinq composantes d’un prompt efficace");
    expect(tout).toContain("NDA 11941432494");
    expect(tout).toContain("Aude Bosvieux");
  });

  it("n'autorise qu'une rédaction à la fois (verrou) et reprend une rédaction interrompue", async () => {
    await ouvrirLivrables(concepteur, programmeId, ["exercices"], idConcepteur);
    const futur = new Date(Date.now() + VERROU_MS).toISOString();
    await service.from("programme_livrables").update({ verrou_jusqua: futur }).eq("programme_id", programmeId).eq("type", "exercices");
    const avant = appels.length;
    await poursuivreLivrables(concepteur, programmeId, options);
    expect(appels.length).toBe(avant); // verrou pris par un autre processus
    let l = (await chargerLivrables(concepteur, programmeId)).exercices!;
    expect(aReprendre(l)).toBe(false);
    // Verrou expiré (processus arrêté) : la rédaction reprend
    await service.from("programme_livrables").update({ verrou_jusqua: new Date(Date.now() - 1000).toISOString() }).eq("id", l.id);
    l = (await chargerLivrables(concepteur, programmeId)).exercices!;
    expect(aReprendre(l)).toBe(true);
    expect(interrompue([l], Date.now() + 4 * VERROU_MS)).toBe(true);
    await poursuivreLivrables(concepteur, programmeId, options);
    l = (await chargerLivrables(concepteur, programmeId)).exercices!;
    expect(l.statut).toBe("pret");
    expect(l.parties).toHaveLength(2);
  });

  it("enregistre l'échec avec un message clair", async () => {
    await ouvrirLivrables(concepteur, programmeId, ["exercices"], idConcepteur);
    await poursuivreLivrables(concepteur, programmeId, { ...options, appel: async () => { throw new Error("Limite de débit de l’API atteinte"); } });
    const l = (await chargerLivrables(concepteur, programmeId)).exercices!;
    expect(l.statut).toBe("echec");
    expect(l.erreur).toContain("Limite de débit");
    expect(l.verrou_jusqua).toBeNull();
  });

  it("laisse lire les livrables mais réserve la génération à l'équipe", async () => {
    expect((await chargerLivrables(lecteur, programmeId)).support?.statut).toBe("pret");
    await expect(ouvrirLivrables(lecteur, programmeId, ["support"], null)).rejects.toThrow();
    await expect(ouvrirLivrables(formateur, programmeId, ["support"], null)).rejects.toThrow();
  });
});

describe("support du formateur", () => {
  it("rédige à partir du support déposé, gardé avec le livrable, en suivant la durée", async () => {
    const source = { fichier_id: crypto.randomUUID(), nom: "Support formateur.pptx", mode: "etoffer" as const, diapos: [{ numero: 1, texte: "La méthode RCTF\nRôle\nContexte", notes: "Exemple du mail client" }] };
    await ouvrirLivrables(concepteur, programmeId, ["support"], idConcepteur, source);
    const avant = appels.length;
    await poursuivreLivrables(concepteur, programmeId, options);
    const nouveaux = appels.slice(avant);
    expect(nouveaux).toHaveLength(2);
    expect(nouveaux[0].contenu[0].text).toContain("<support_formateur");
    expect(nouveaux[0].contenu[0].text).toContain("[Notes du formateur] Exemple du mail client");
    expect(nouveaux[0].contenu[1].text).toContain("32 diapositives");
    expect(nouveaux[0].contenu[1].text).toContain("étoffe-le");
    const l = (await chargerLivrables(concepteur, programmeId)).support!;
    expect(l.statut).toBe("pret");
    expect(l.source?.mode).toBe("etoffer");
    // Régénéré de zéro : plus de support du formateur
    await ouvrirLivrables(concepteur, programmeId, ["support"], idConcepteur);
    expect((await chargerLivrables(concepteur, programmeId)).support!.source).toBeNull();
    await poursuivreLivrables(concepteur, programmeId, options);
  });
});

describe("fichiers déposés", () => {
  it("stocke un fichier dans le dossier de la formation, lisible selon les droits du programme", async () => {
    const chemin = cheminFichier(programmeId, "Support retravaillé v2.pptx");
    expect(chemin).toMatch(new RegExp(`^${programmeId}/[0-9a-f]{8}-Support-retravaille-v2\\.pptx$`));
    const { error } = await concepteur.storage.from("livrables").upload(chemin, new Blob(["contenu"]), { contentType: "application/octet-stream" });
    expect(error).toBeNull();
    const { error: e2 } = await concepteur.from("programme_fichiers").insert({ programme_id: programmeId, rubrique: "support", nom: "Support retravaillé v2.pptx", chemin, taille: 7, depose_par: idConcepteur });
    expect(e2).toBeNull();
    const { data: lu } = await lecteur.from("programme_fichiers").select("nom").eq("programme_id", programmeId);
    expect(lu?.map((f) => f.nom)).toEqual(["Support retravaillé v2.pptx"]);
    // Le lecteur ne dépose pas ; le formateur non attribué ne voit rien
    const { error: refus } = await lecteur.storage.from("livrables").upload(cheminFichier(programmeId, "x.pdf"), new Blob(["x"]));
    expect(refus).not.toBeNull();
    const { data: rien } = await formateur.from("programme_fichiers").select("id").eq("programme_id", programmeId);
    expect(rien).toEqual([]);
  });

  it("une seule version finale par rubrique, désignée par l'équipe", async () => {
    const ajouter = async (nom: string) =>
      (await concepteur.from("programme_fichiers").insert({ programme_id: programmeId, rubrique: "support", nom, chemin: cheminFichier(programmeId, nom), taille: 1 }).select("id").single()).data!.id as string;
    const [a, b] = [await ajouter("Final A.pptx"), await ajouter("Final B.pptx")];
    expect((await concepteur.from("programme_fichiers").update({ final: true }).eq("id", a)).error).toBeNull();
    // Deuxième fichier final dans la même rubrique : refusé par la base
    expect((await concepteur.from("programme_fichiers").update({ final: true }).eq("id", b)).error).not.toBeNull();
    // Le lecteur ne peut rien changer
    const { count } = await lecteur.from("programme_fichiers").update({ final: false }, { count: "exact" }).eq("id", a);
    expect(count ?? 0).toBe(0);
    const { data } = await lecteur.from("programme_fichiers").select("nom, final").eq("programme_id", programmeId).eq("final", true);
    expect(data).toEqual([{ nom: "Final A.pptx", final: true }]);
  });
});

describe("suppression d'une formation", () => {
  it("supprime la formation et ses livrables ; une formation publiée seulement par l'admin", async () => {
    const id = await creerProgramme(concepteur, { ...FICHE_IA_300, titre: "TEST LIVRABLES à supprimer" }, { auteur: idConcepteur, origine: "libre", motif: "Test" });
    await ouvrirLivrables(concepteur, id, ["support"], idConcepteur);
    await service.from("programmes").update({ statut: "publie" }).eq("id", id);
    const refus = await concepteur.from("programmes").delete({ count: "exact" }).eq("id", id);
    expect(refus.count).toBe(0);
    const ok = await admin.from("programmes").delete({ count: "exact" }).eq("id", id);
    expect(ok.count).toBe(1);
    const { count } = await service.from("programme_livrables").select("id", { count: "exact", head: true }).eq("programme_id", id);
    expect(count).toBe(0);
  });
});
