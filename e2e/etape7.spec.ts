// Étape 7 : serveur MCP de bout en bout. Jeton créé dans l'interface, puis un vrai client
// MCP (transport Streamable HTTP, comme Claude Code) appelle /api/mcp ; révocation effective.
import { test, expect } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seConnecter, service } from "./outils";

const URL_MCP = "http://localhost:3000/api/mcp";

async function nettoyer() {
  await service.from("api_tokens").delete().like("libelle", "E2E%");
  await service.from("idees").delete().like("titre", "E2E MCP%");
}
test.beforeAll(nettoyer);
test.afterAll(nettoyer);

async function connecterClient(jeton: string) {
  const client = new Client({ name: "e2e", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(URL_MCP), { requestInit: { headers: { Authorization: `Bearer ${jeton}` } } }));
  return client;
}

test("jeton personnel, appels MCP par HTTP, puis révocation", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Accès Claude (MCP)" }).click();
  await expect(page.getByTestId("url-mcp")).toHaveText("http://localhost:3000/api/mcp");

  await page.getByLabel("Nom du jeton").fill("E2E Claude Code");
  await page.getByRole("button", { name: "Créer un jeton" }).click();
  const jeton = (await page.getByTestId("jeton").textContent())!.trim();
  expect(jeton).toMatch(/^forge_/);
  await expect(page.getByText(`claude mcp add --transport http esme-forge ${URL_MCP} --header "Authorization: Bearer ${jeton}"`)).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape7-jeton.png", fullPage: true });

  // Un vrai client MCP, comme Claude Code
  const client = await connecterClient(jeton);
  expect(client.getServerVersion()?.name).toBe("esme-forge");
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([
    "add_idee", "check_elearning_quality", "create_elearning_from_programme", "create_programme_from_table", "enregistrer_partie_livrable",
    "get_elearning", "get_programme", "lire_deroule", "lire_rubriques_fiche", "list_programmes", "modifier_deroule", "modifier_rubrique_fiche",
    "preparer_redaction_livrable", "search_veille", "update_elearning_screen",
  ]);

  const fiche = (await client.callTool({ name: "get_programme", arguments: { ref: "IA 300" } })) as unknown as { structuredContent: { fiche: { titre: string } } };
  expect(fiche.structuredContent.fiche.titre).toBeTruthy();

  const veille = (await client.callTool({ name: "search_veille", arguments: { recherche: "règlement" } })) as { content: { text: string }[] };
  expect(veille.content[0].text).toContain("https://eur-lex.europa.eu/eli/reg/2024/1689/oj");

  const idee = (await client.callTool({
    name: "add_idee",
    arguments: { titre: "E2E MCP Déployez l’IA générative en bureau d’études", catalogue: "socle", enjeu: "IA et transformation numérique", secteur: "Industrie", thematique: "IA" },
  })) as unknown as { structuredContent: { id: string; lien: string } };
  expect(idee.structuredContent.lien).toContain(`/idees/${idee.structuredContent.id}`);
  await client.close();

  // L'idée créée depuis Claude apparaît dans l'application, origine « Serveur MCP »
  await page.goto(`/idees/${idee.structuredContent.id}`);
  await expect(page.getByText("Serveur MCP")).toBeVisible();

  // Usage visible, puis révocation : le jeton ne fonctionne plus
  await page.goto("/acces-claude");
  const ligne = page.getByRole("row", { name: /E2E Claude Code/ });
  await expect(ligne).not.toContainText("Jamais");
  await page.getByRole("button", { name: "Révoquer le jeton E2E Claude Code" }).click();
  await expect(ligne).toContainText("Révoqué");
  await page.screenshot({ path: "docs/captures/etape7-acces-claude.png", fullPage: true });
  await expect(connecterClient(jeton)).rejects.toThrow();
});

test("sans jeton valide, le serveur MCP répond 401", async ({ request }) => {
  const corps = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  const entetes = { "Content-Type": "application/json", Accept: "application/json, text/event-stream" };
  expect((await request.post("/api/mcp", { data: corps, headers: entetes })).status()).toBe(401);
  const r = await request.post("/api/mcp", { data: corps, headers: { ...entetes, Authorization: "Bearer forge_inconnu_inconnu_inconnu_inconnu" } });
  expect(r.status()).toBe(401);
  expect(r.headers()["www-authenticate"]).toContain("Bearer");
});

test("le formateur n'a pas la page d'accès", async ({ page }) => {
  await seConnecter(page, "formateur");
  await page.goto("/acces-claude");
  await expect(page).toHaveURL(/refus=1/);
});
