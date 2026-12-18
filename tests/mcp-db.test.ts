// Étape 7 : serveur MCP contre la base locale. Jetons (hash, révocation, expiration),
// session au nom du propriétaire (RLS), et les outils appelés par un vrai client MCP.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { connecter, service } from "./helpers";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { authentifier, clientUtilisateur, creerJeton, genererJeton, hacher, jetonDeLEnTete, revoquerJeton, type Identite } from "@/lib/mcp/jetons";
import { creerServeurMcp } from "@/lib/mcp/serveur";

let concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient, admin: SupabaseClient;
const jetons: Record<string, string> = {};

async function clientMcp(jeton: string) {
  const identite = (await authentifier(jeton))!;
  const supabase = await clientUtilisateur(identite);
  const serveur = creerServeurMcp(supabase, identite);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([serveur.connect(a), client.connect(b)]);
  return client;
}
type Resultat = { isError?: boolean; content: { type: string; text: string }[]; structuredContent?: Record<string, unknown> };
async function appeler(client: Client, name: string, args: Record<string, unknown>) {
  const r = (await client.callTool({ name, arguments: args })) as Resultat;
  return {
    erreur: r.isError ? r.content[0].text : null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- résultats JSON libres, vérifiés par les assertions
    donnees: r.structuredContent as Record<string, any> };
}

beforeAll(async () => {
  [admin, concepteur, lecteur, formateur] = await Promise.all(["admin", "concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
  jetons.concepteur = await creerJeton(concepteur, "TEST MCP concepteur", 30);
  jetons.lecteur = await creerJeton(lecteur, "TEST MCP lecteur", null);
  jetons.formateur = await creerJeton(formateur, "TEST MCP formateur", null);
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST MCP%");
  await service.from("idees").delete().like("titre", "TEST MCP%");
  await service.from("api_tokens").delete().like("libelle", "TEST MCP%");
});

describe("jetons", () => {
  it("sont aléatoires, préfixés, et seul leur hash est stocké", async () => {
    const a = genererJeton(), b = genererJeton();
    expect(a.clair).toMatch(/^forge_[A-Za-z0-9_-]{43}$/);
    expect(a.clair).not.toBe(b.clair);
    expect(a.hash).toBe(hacher(a.clair));
    const { data } = await service.from("api_tokens").select("hash, prefixe").eq("libelle", "TEST MCP concepteur").single();
    expect(data!.hash).toBe(hacher(jetons.concepteur));
    expect(JSON.stringify(data)).not.toContain(jetons.concepteur);
    expect(jetons.concepteur.startsWith(data!.prefixe)).toBe(true);
  });

  it("lit l'en-tête Authorization", () => {
    expect(jetonDeLEnTete(`Bearer ${jetons.concepteur}`)).toBe(jetons.concepteur);
    expect(jetonDeLEnTete(`Basic ${jetons.concepteur}`)).toBeNull();
    expect(jetonDeLEnTete("Bearer autre-chose")).toBeNull();
    expect(jetonDeLEnTete(null)).toBeNull();
  });

  it("authentifie avec le rôle du propriétaire ; refuse un jeton inconnu", async () => {
    expect(await authentifier(jetons.concepteur)).toMatchObject({ role: "concepteur", email: "concepteur@esme-forge.test" });
    expect(await authentifier(genererJeton().clair)).toBeNull();
  });

  it("refuse un jeton révoqué (définitivement) ou expiré", async () => {
    const r = await creerJeton(concepteur, "TEST MCP révoqué", 30);
    const { data } = await concepteur.from("api_tokens").select("id").eq("libelle", "TEST MCP révoqué").single();
    await revoquerJeton(concepteur, data!.id);
    expect(await authentifier(r)).toBeNull();
    const { error } = await concepteur.from("api_tokens").update({ revoque: false }).eq("id", data!.id);
    expect(error?.message).toContain("ne peut pas être réactivé");

    const e = await creerJeton(concepteur, "TEST MCP expiré", 30);
    await service.from("api_tokens").update({ expire_le: "2020-01-01" }).eq("libelle", "TEST MCP expiré");
    expect(await authentifier(e)).toBeNull();
  });

  it("chacun ne voit que ses jetons ; l'admin les voit tous et peut révoquer", async () => {
    const { data: vus } = await lecteur.from("api_tokens").select("libelle");
    expect(vus!.map((j) => j.libelle)).toEqual(["TEST MCP lecteur"]);
    const { data: tous } = await admin.from("api_tokens").select("libelle").like("libelle", "TEST MCP%");
    expect(tous!.length).toBeGreaterThanOrEqual(5);
    const autre = await lecteur.from("api_tokens").update({ revoque: true }).eq("libelle", "TEST MCP concepteur").select();
    expect(autre.data).toHaveLength(0);
  });

  it("la session ouverte agit comme le propriétaire du jeton (RLS)", async () => {
    const id = (await authentifier(jetons.lecteur)) as Identite;
    const c = await clientUtilisateur(id);
    const { data: role } = await c.rpc("role_courant");
    expect(role).toBe("lecteur");
    const ecriture = await c.from("idees").insert({ titre: "TEST MCP interdit", catalogue: "socle", enjeu: "IA" }).select();
    expect(ecriture.error).not.toBeNull();
  });
});

describe("outils MCP (client MCP réel)", () => {
  let client: Client;
  beforeAll(async () => {
    client = await clientMcp(jetons.concepteur);
  });

  it("expose les quinze outils avec leurs schémas", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "add_idee", "check_elearning_quality", "create_elearning_from_programme", "create_programme_from_table", "enregistrer_partie_livrable",
      "get_elearning", "get_programme", "lire_deroule", "lire_rubriques_fiche", "list_programmes", "modifier_deroule", "modifier_rubrique_fiche",
      "preparer_redaction_livrable", "search_veille", "update_elearning_screen",
    ]);
    expect(tools.find((t) => t.name === "update_elearning_screen")!.inputSchema.required).toEqual(["id", "ecran"]);
    expect(tools.find((t) => t.name === "check_elearning_quality")!.annotations?.readOnlyHint).toBe(true);
    const add = tools.find((t) => t.name === "add_idee")!;
    expect(add.inputSchema.required).toEqual(expect.arrayContaining(["titre", "catalogue", "enjeu", "secteur"]));
    expect(tools.find((t) => t.name === "search_veille")!.annotations?.readOnlyHint).toBe(true);
  });

  it("list_programmes et get_programme (par référence)", async () => {
    const l = await appeler(client, "list_programmes", { recherche: "IA 300" });
    expect(l.donnees.programmes.map((p: { ref: string }) => p.ref)).toContain("IA 300");
    const g = await appeler(client, "get_programme", { ref: "ia300" });
    expect(g.erreur).toBeNull();
    expect(g.donnees).toMatchObject({ ref: "IA 300", fiche: { thematique: "IA" }, mentions: { referente_handicap: "Aude Bosvieux", nda: "11941432494" } });
    expect(g.donnees.fiche.objectifs.length).toBeGreaterThan(2);
    expect((await appeler(client, "get_programme", { ref: "ZZ 999" })).erreur).toContain("Aucun programme");
  });

  it("valide les entrées (schéma)", async () => {
    const r = await appeler(client, "add_idee", { titre: "TEST MCP", catalogue: "premium", enjeu: "x", secteur: "y" });
    expect(r.erreur).toMatch(/catalogue|Invalid/i);
  });

  it("create_programme_from_table : aperçu, puis création en brouillon ; doublons écartés", async () => {
    const tableau = {
      colonnes: ["Réf.", "Intitulé", "Durée", "Public visé", "Objectifs"],
      lignes: [
        ["", "TEST MCP Pilotez la maintenance prédictive par l’IA", "2 jours", "Responsables maintenance", "Identifier les cas d’usage.\nPiloter un projet pilote."],
        ["", "TEST MCP Pilotez la maintenance prédictive par l’IA", "2 jours", "", ""],
        ["IA 300", "Titre existant", "1", "", ""],
      ],
      defauts: { thematique: "IA" },
    };
    const apercu = await appeler(client, "create_programme_from_table", tableau);
    expect(apercu.donnees).toMatchObject({ mode: "apercu", bilan: { crees: 0, prets: 1, ignorees: 2 } });
    expect(apercu.donnees.correspondances).toMatchObject({ "Intitulé": "titre", "Durée": "duree", "Public visé": "public_cible" });
    expect((await service.from("programmes").select("id").like("titre", "TEST MCP%")).data).toHaveLength(0);

    const r = await appeler(client, "create_programme_from_table", { ...tableau, creer: true });
    expect(r.donnees.bilan).toMatchObject({ crees: 1, ignorees: 2 });
    const cree = r.donnees.lignes.find((l: { statut: string }) => l.statut === "cree");
    expect(cree.ref).toMatch(/^IA \d{3}X\d+$/);
    const { data: p } = await service.from("programmes").select("statut, origine, duree_jours").eq("id", cree.id).single();
    expect(p).toMatchObject({ statut: "brouillon", origine: "mcp", duree_jours: 2 });

    const encore = await appeler(client, "create_programme_from_table", { ...tableau, creer: true });
    expect(encore.donnees.bilan.crees).toBe(0);
  });

  it("add_idee : règles ESME, note /100 calculée par la base, lien vers la veille", async () => {
    const { data: nis2 } = await service.from("veille_notes").select("id").like("titre", "NIS 2%").single();
    const ok = await appeler(client, "add_idee", {
      titre: "TEST MCP Sécurisez les réseaux électriques face aux cyberattaques",
      catalogue: "niche", enjeu: "Cybersécurité et résilience", secteur: "Énergie et environnement", thematique: "cyb",
      arguments: [{ texte: "NIS 2 inclut l’énergie.", notes_veille: [nis2!.id] }],
      notes: [{ critere: "alignement", note_sur_10: 10 }, { critere: "demande", note_sur_10: 5 }],
    });
    expect(ok.erreur).toBeNull();
    expect(ok.donnees).toMatchObject({ statut: "proposee", note_sur_100: 30, motif_rejet: null, alerte_plateau: null });
    const { data: idee } = await service.from("idees").select("origine, thematique, idee_notes (note_id)").eq("id", ok.donnees.id).single();
    expect(idee).toMatchObject({ origine: "mcp", thematique: "CYB", idee_notes: [{ note_id: nis2!.id }] });

    const exclue = await appeler(client, "add_idee", {
      titre: "TEST MCP Maîtrisez Excel et la bureautique", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie",
    });
    expect(exclue.donnees).toMatchObject({ statut: "rejetee", motif_rejet: "Thématique hors périmètre : bureautique." });

    const plateau = await appeler(client, "add_idee", {
      titre: "TEST MCP Réglez les robots de soudage", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie", plateau_technique: true,
    });
    expect(plateau.donnees.alerte_plateau).toContain("via partenaire / site employeur");

    const proscrit = await appeler(client, "add_idee", {
      titre: "TEST MCP Financez par l’argent public", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie",
    });
    expect(proscrit.erreur).toContain("argent public");
  });

  it("search_veille : notes avec leurs faits et URL", async () => {
    const r = await appeler(client, "search_veille", { recherche: "NIS 2" });
    expect(r.donnees.nombre).toBeGreaterThan(0);
    const note = r.donnees.notes[0];
    expect(note.faits[0].url).toMatch(/^https:\/\/eur-lex\.europa\.eu\//);
    const filtre = await appeler(client, "search_veille", { secteur: "Énergie et environnement", flux: "sectorielle" });
    expect(filtre.donnees.notes.map((n: { titre: string }) => n.titre)).toEqual(expect.arrayContaining([expect.stringContaining("CSRD")]));
    expect(filtre.donnees.notes.every((n: { flux: string }) => n.flux === "sectorielle")).toBe(true);
  });
});

describe("droits par rôle via MCP", () => {
  it("le lecteur lit mais ne crée ni programme ni idée", async () => {
    const c = await clientMcp(jetons.lecteur);
    expect((await appeler(c, "search_veille", {})).donnees.nombre).toBeGreaterThan(0);
    expect((await appeler(c, "create_programme_from_table", { colonnes: ["Titre"], lignes: [["TEST MCP x"]], creer: true })).erreur).toContain("réservé");
    expect((await appeler(c, "add_idee", { titre: "TEST MCP lecteur", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie" })).erreur).toContain("réservé");
  });

  it("le formateur ne voit que ses programmes et pas la veille", async () => {
    const c = await clientMcp(jetons.formateur);
    const l = await appeler(c, "list_programmes", { limite: 200 });
    const { data: siens } = await service.from("programme_formateurs").select("programme_id").eq("profil_id", (await authentifier(jetons.formateur))!.profilId);
    expect(l.donnees.nombre).toBe(siens!.length);
    expect((await appeler(c, "search_veille", {})).donnees.nombre).toBe(0);
  });
});
