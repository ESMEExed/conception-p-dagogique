// Rédaction avec l'abonnement Claude (claude.ai) : connexion du connecteur (OAuth 2.1 avec PKCE,
// consentement dans Forge) et carte « Ou rédiger avec mon abonnement Claude » sur le support.
import { createHash, randomBytes } from "node:crypto";
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";

const RETOUR = "http://localhost:6274/oauth/callback";
let id = "";
test.beforeAll(async () => {
  await supprimerProgrammesTest();
  id = (await creerProgrammeTest("E2E rédaction claude.ai")).id;
});
test.afterAll(async () => {
  await supprimerProgrammesTest();
  await service.from("oauth_clients").delete().like("nom", "E2E Claude%");
  await service.from("api_tokens").delete().like("libelle", "Connecteur E2E Claude%");
});
test.use({ viewport: { width: 1440, height: 1000 } });

test("claude.ai se connecte à Forge : découverte, enregistrement, consentement, jeton", async ({ page, request }) => {
  // Sans jeton, le serveur MCP indique où trouver le serveur d'autorisation
  const sans = await request.post("/api/mcp", { data: {} });
  expect(sans.status()).toBe(401);
  expect(sans.headers()["www-authenticate"]).toContain("/.well-known/oauth-protected-resource");
  const meta = await (await request.get("/.well-known/oauth-authorization-server")).json();
  expect(meta.code_challenge_methods_supported).toEqual(["S256"]);

  const client = await (await request.post("/api/oauth/register", { data: { client_name: "E2E Claude", redirect_uris: [RETOUR] } })).json();
  expect(client.client_id).toMatch(/^forge_client_/);
  expect((await request.post("/api/oauth/register", { data: { redirect_uris: ["http://exemple.fr/cb"] } })).status()).toBe(400);

  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const autoriser = `/oauth/autoriser?${new URLSearchParams({
    client_id: client.client_id, redirect_uri: RETOUR, response_type: "code", code_challenge: challenge, code_challenge_method: "S256", state: "etat-e2e",
  })}`;

  await seConnecter(page, "concepteur");
  await page.goto(autoriser);
  await expect(page.getByRole("heading", { name: "Connecter E2E Claude à ESME Forge" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/claude-ai-consentement.png" });

  let retour = "";
  await page.route("http://localhost:6274/**", async (r) => { retour = r.request().url(); await r.fulfill({ body: "ok" }); });
  await page.getByRole("button", { name: "Autoriser" }).click();
  await expect.poll(() => retour).toContain("code=forge_code_");
  const u = new URL(retour);
  expect(u.searchParams.get("state")).toBe("etat-e2e");

  const jeton = await request.post("/api/oauth/token", {
    form: { grant_type: "authorization_code", code: u.searchParams.get("code")!, redirect_uri: RETOUR, client_id: client.client_id, code_verifier: verifier },
  });
  expect(jeton.status()).toBe(200);
  const { access_token } = await jeton.json();
  // Le jeton ouvre le serveur MCP, avec les outils de rédaction
  const outils = await request.post("/api/mcp", {
    headers: { authorization: `Bearer ${access_token}`, accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  expect(outils.status()).toBe(200);
  expect(await outils.text()).toContain("preparer_redaction_livrable");
  // Le code ne sert qu'une fois
  expect((await request.post("/api/oauth/token", {
    form: { grant_type: "authorization_code", code: u.searchParams.get("code")!, redirect_uri: RETOUR, client_id: client.client_id, code_verifier: verifier },
  })).status()).toBe(400);
});

test("le support propose les deux voies : clé API (Générer) et abonnement claude.ai", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/support`);
  await expect(page.getByText("Ou rédiger avec mon abonnement Claude (claude.ai)")).toBeVisible();
  await expect(page.getByRole("button", { name: /Générer/ }).first()).toBeVisible();
  const demande = page.getByTestId("demande-claude-ai");
  await expect(demande).toContainText("preparer_redaction_livrable");
  await expect(page.getByRole("button", { name: "Copier la demande" })).toBeVisible();
  await page.getByText("Ou rédiger avec mon abonnement Claude (claude.ai)").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/claude-ai-redaction.png", fullPage: true });
});
