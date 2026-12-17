// Rédaction avec l'abonnement Claude (claude.ai) contre la base locale : connexion OAuth 2.1
// (enregistrement du client, consentement, PKCE, jeton), puis les outils MCP de rédaction
// (livrables partie par partie, déroulé, rubriques de fiche), sans reprise par la clé API.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { authentifier, clientUtilisateur, creerJeton } from "@/lib/mcp/jetons";
import { creerServeurMcp } from "@/lib/mcp/serveur";
import { challengeDe, creerCode, echangerCode, enregistrerClient, metadonneesRessource, metadonneesServeur, redirectionValide, verifierDemande } from "@/lib/mcp/oauth";
import { aReprendre, chargerLivrables, interrompue, ouvrirLivrables, poursuivreLivrables, REDACTION_CLAUDE_AI } from "@/lib/livrables/livrables";
import { MEMO, PARTIE_SUPPORT } from "./fixtures/livrables";

let concepteur: SupabaseClient, lecteur: SupabaseClient;
let idConcepteur: string, programmeId: string, client: Client, clientLecteur: Client;

async function clientMcp(jeton: string) {
  const identite = (await authentifier(jeton))!;
  const serveur = creerServeurMcp(await clientUtilisateur(identite), identite);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const c = new Client({ name: "test", version: "1.0.0" });
  await Promise.all([serveur.connect(a), c.connect(b)]);
  return c;
}
type Resultat = { isError?: boolean; content: { type: string; text: string }[]; structuredContent?: Record<string, unknown> };
async function appeler(c: Client, name: string, args: Record<string, unknown>) {
  const r = (await c.callTool({ name, arguments: args })) as Resultat;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- résultats JSON libres, vérifiés par les assertions
  return { erreur: r.isError ? r.content[0].text : null, donnees: r.structuredContent as Record<string, any> };
}

beforeAll(async () => {
  [concepteur, lecteur] = await Promise.all(["concepteur", "lecteur"].map((r) => connecter(`${r}@esme-forge.test`)));
  idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, { ...FICHE_IA_300, duree_jours: 1, titre: "TEST CLAUDEAI Exploitez l’IA générative" }, {
    auteur: idConcepteur, origine: "libre", motif: "Test claude.ai",
  });
  client = await clientMcp(await creerJeton(concepteur, "TEST CLAUDEAI concepteur", 30));
  clientLecteur = await clientMcp(await creerJeton(lecteur, "TEST CLAUDEAI lecteur", 30));
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST CLAUDEAI%");
  await service.from("api_tokens").delete().or("libelle.like.TEST CLAUDEAI%,libelle.like.Connecteur TEST CLAUDEAI%");
  await service.from("oauth_clients").delete().like("nom", "TEST CLAUDEAI%");
});

describe("connexion OAuth de claude.ai", () => {
  const retour = "https://claude.ai/api/mcp/auth_callback";
  const verifier = randomBytes(32).toString("base64url");

  it("publie les métadonnées de découverte", () => {
    expect(metadonneesRessource().resource).toMatch(/\/api\/mcp$/);
    const m = metadonneesServeur();
    expect(m.code_challenge_methods_supported).toEqual(["S256"]);
    expect(m.registration_endpoint).toMatch(/\/api\/oauth\/register$/);
  });

  it("n'accepte que des adresses de retour https (ou locales)", async () => {
    expect(redirectionValide(retour)).toBe(true);
    expect(redirectionValide("http://localhost:6274/callback")).toBe(true);
    expect(redirectionValide("http://exemple.fr/cb")).toBe(false);
    expect(redirectionValide("javascript:alert(1)")).toBe(false);
    await expect(enregistrerClient({ redirect_uris: ["http://exemple.fr/cb"] })).rejects.toThrow(/https obligatoire/);
  });

  it("enregistre le client, crée un code à usage unique et l'échange contre un jeton (PKCE)", async () => {
    const c = await enregistrerClient({ redirect_uris: [retour], client_name: "TEST CLAUDEAI Claude" });
    const demande = { client_id: c.client_id, redirect_uri: retour, response_type: "code", code_challenge: challengeDe(verifier), code_challenge_method: "S256", state: "xyz" };
    expect((await verifierDemande(demande)).nom).toBe("TEST CLAUDEAI Claude");
    await expect(verifierDemande({ ...demande, redirect_uri: "https://ailleurs.fr/cb" })).rejects.toThrow(/non enregistrée/);
    await expect(verifierDemande({ ...demande, code_challenge_method: "plain" })).rejects.toThrow(/PKCE/);

    const code = await creerCode(demande, idConcepteur);
    const { data: stocke } = await service.from("oauth_codes").select("hash").eq("client_id", c.client_id).single();
    expect(stocke!.hash).not.toBe(code);

    const base = { grant_type: "authorization_code", code, redirect_uri: retour, client_id: c.client_id };
    await expect(echangerCode({ ...base, code_verifier: "mauvais-verifier-mauvais-verifier-mauvais-verif" })).rejects.toThrow(/PKCE|Code invalide/);
    // Un code consommé (même par une tentative ratée) ne sert plus : on en refait un
    const code2 = await creerCode(demande, idConcepteur);
    const jeton = await echangerCode({ ...base, code: code2, code_verifier: verifier });
    expect(jeton.token_type).toBe("Bearer");
    expect(await authentifier(jeton.access_token)).toMatchObject({ role: "concepteur" });
    await expect(echangerCode({ ...base, code: code2, code_verifier: verifier })).rejects.toThrow(/déjà utilisé/);
    const { data } = await service.from("api_tokens").select("libelle, expire_le").eq("libelle", "Connecteur TEST CLAUDEAI Claude (OAuth)").single();
    expect(data!.expire_le).not.toBeNull();
  });
});

describe("rédaction des livrables depuis claude.ai", () => {
  it("prépare la rédaction : règles ESME, contexte, consigne par partie et format JSON", async () => {
    const { erreur, donnees } = await appeler(client, "preparer_redaction_livrable", { id: programmeId, type: "support" });
    expect(erreur).toBeNull();
    expect(donnees.regles_esme).toContain("SIGNATURE PÉDAGOGIQUE ESME");
    expect(donnees.contexte).toContain("<formation");
    expect(donnees.parties.length).toBe(donnees.a_rediger);
    expect(donnees.parties[0].consigne).toMatch(/diapositives/);
    expect(donnees.format_partie.properties.diapositives).toBeDefined();
    const l = (await chargerLivrables(concepteur, programmeId)).support!;
    expect(l.modele).toBe(REDACTION_CLAUDE_AI);
    // Jamais reprise par la clé API, ni signalée comme « interrompue »
    expect(aReprendre(l)).toBe(false);
    expect(interrompue([l], Date.now() + 3_600_000)).toBe(false);
    let appels = 0;
    await poursuivreLivrables(concepteur, programmeId, {
      modele: "x", budgetMs: 2000, messageErreur: () => "",
      appel: async () => { appels++; throw new Error("ne doit pas être appelé"); },
    });
    expect(appels).toBe(0);
  });

  it("refuse une partie mal formée ou hors ordre, puis enregistre les parties jusqu'au livrable prêt", async () => {
    const mal = await appeler(client, "enregistrer_partie_livrable", { id: programmeId, type: "support", index: 0, partie: { titre: "x" } });
    expect(mal.erreur).toMatch(/format attendu/);
    const loin = await appeler(client, "enregistrer_partie_livrable", { id: programmeId, type: "support", index: 5, partie: PARTIE_SUPPORT });
    expect(loin.erreur).toMatch(/Partie attendue : n° 0/);
    const total = (await chargerLivrables(concepteur, programmeId)).support!.plan.length;
    let r;
    for (let i = 0; i < total; i++) r = await appeler(client, "enregistrer_partie_livrable", { id: programmeId, type: "support", index: i, partie: PARTIE_SUPPORT });
    expect(r!.donnees).toMatchObject({ pret: true, redigees: total });
    expect((await chargerLivrables(concepteur, programmeId)).support!.statut).toBe("pret");
    // La fiche mémo, par la même voie
    await appeler(client, "preparer_redaction_livrable", { ref: undefined, id: programmeId, type: "memo" });
    const m = await appeler(client, "enregistrer_partie_livrable", { id: programmeId, type: "memo", index: 0, partie: MEMO });
    expect(m.donnees.pret).toBe(true);
  });

  it("le bouton « Générer » (clé API) reprend la main : le marqueur disparaît", async () => {
    await ouvrirLivrables(concepteur, programmeId, ["support"], idConcepteur);
    const l = (await chargerLivrables(concepteur, programmeId)).support!;
    expect(l.modele).toBeNull();
    expect(aReprendre(l)).toBe(true);
  });

  it("réservé à l'équipe : le lecteur ne peut pas rédiger", async () => {
    const r = await appeler(clientLecteur, "preparer_redaction_livrable", { id: programmeId, type: "support" });
    expect(r.erreur).toMatch(/réservé aux administrateurs et aux concepteurs/);
  });
});

describe("déroulé et fiche depuis claude.ai", () => {
  it("lit puis enregistre un déroulé retravaillé, qui devient la référence", async () => {
    const { donnees } = await appeler(client, "lire_deroule", { id: programmeId });
    expect(donnees.origine).toBe("Déroulé de départ");
    const deroule = structuredClone(donnees.deroule);
    deroule.objectif_strategique = "TEST CLAUDEAI objectif retravaillé";
    expect((await appeler(client, "modifier_deroule", { id: programmeId, deroule: { blocs: [] } })).erreur).toMatch(/format attendu|au moins une séquence/);
    expect((await appeler(client, "modifier_deroule", { id: programmeId, deroule })).erreur).toBeNull();
    const relu = await appeler(client, "lire_deroule", { id: programmeId });
    expect(relu.donnees.origine).toBe("Modifié par l’équipe");
    expect(relu.donnees.deroule.objectif_strategique).toBe("TEST CLAUDEAI objectif retravaillé");
    expect((await appeler(clientLecteur, "modifier_deroule", { id: programmeId, deroule })).erreur).toMatch(/ne pouvez pas/);
  });

  it("lit les rubriques en texte et réécrit une rubrique avec une nouvelle version", async () => {
    const { donnees } = await appeler(client, "lire_rubriques_fiche", { id: programmeId });
    const objectifs = donnees.rubriques.find((r: { rubrique: string }) => r.rubrique === "objectifs");
    expect(objectifs.format).toMatch(/verbe d’action/);
    const texte = `${objectifs.texte}\nÉvaluer la qualité d’une réponse produite par l’IA`;
    const r = await appeler(client, "modifier_rubrique_fiche", { id: programmeId, rubrique: "objectifs", texte });
    expect(r.erreur).toBeNull();
    expect(r.donnees.version).toBeGreaterThan(1);
    const { data } = await service.from("programme_sections").select("contenu").eq("programme_id", programmeId).eq("type", "objectifs").single();
    expect(JSON.stringify(data!.contenu)).toContain("Évaluer la qualité d’une réponse produite par l’IA");
  });
});
