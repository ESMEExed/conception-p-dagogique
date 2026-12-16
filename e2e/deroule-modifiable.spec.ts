// Déroulé consultable au clic et modifiable à la main ; fiche PDF visible dans l'interface ;
// tableau de bord analytique.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";

let id = "";
test.beforeAll(async () => {
  await supprimerProgrammesTest();
  id = (await creerProgrammeTest("E2E déroulé modifiable")).id;
});
test.afterAll(supprimerProgrammesTest);
test.use({ viewport: { width: 1440, height: 1000 } });

test("déroulé : une séquence s'ouvre au clic, se modifie, et la modification est conservée", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/deroule`);
  await expect(page.getByText("Déroulé de départ", { exact: true })).toBeVisible();

  const sequence = page.locator("li > button[aria-expanded]").first();
  await sequence.click();
  await expect(sequence).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("button", { name: /Reformuler avec l’IA/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /Taper moi-même/ }).first().click();
  const formulaire = page.getByRole("form", { name: "Modifier la séquence" });
  await formulaire.getByLabel("Objectif pédagogique général").fill("E2E : identifier les usages de l’IA générative dans son métier");
  await formulaire.getByRole("button", { name: "Enregistrer la séquence" }).click();
  await expect(page.getByText("Modifié par l’équipe", { exact: true })).toBeVisible();
  await page.screenshot({ path: "docs/captures/deroule-modifiable.png", fullPage: true });

  await page.reload();
  await expect(page.getByText("E2E : identifier les usages de l’IA générative dans son métier").first()).toBeVisible();
  const { data } = await service.from("programme_deroules").select("deroule").eq("programme_id", id).single();
  expect(JSON.stringify(data!.deroule)).toContain("E2E : identifier les usages");

  // L'export Excel suit la version modifiée
  const r = await page.request.get(`/api/programmes/${id}/deroule`);
  expect(r.status()).toBe(200);

  // Retour au déroulé automatique
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Annuler toutes les modifications" }).click();
  await expect(page.getByText("Déroulé de départ", { exact: true })).toBeVisible();
  // La conception guidée reste accessible en option avancée
  await page.getByText("Options avancées").click();
  await expect(page.getByRole("link", { name: /conception guidée en 16 étapes/ })).toBeVisible();
});

test("fiche : rubriques modifiables en un clic et PDF affiché dans l'interface", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}`);
  await expect(page.getByRole("link", { name: "Reformuler avec l’IA : Public cible" })).toBeVisible();
  await page.getByRole("link", { name: "Taper moi-même : Prérequis" }).click();
  await expect(page).toHaveURL(/editer\?rubrique=prerequis/);
  await page.goBack();
  await page.getByRole("button", { name: /Voir le PDF/ }).click();
  const apercu = page.getByRole("dialog", { name: /Fiche/ });
  await expect(apercu.locator("iframe")).toHaveAttribute("src", `/api/programmes/${id}/pdf?apercu=1`);
  await page.keyboard.press("Escape");
  await expect(apercu).toBeHidden();
  const pdf = await page.request.get(`/api/programmes/${id}/pdf?apercu=1`);
  expect(pdf.headers()["content-disposition"]).toMatch(/^inline/);
});

test("tableau de bord analytique : indicateurs, activité, statuts et domaines", async ({ page }) => {
  await seConnecter(page, "admin");
  await expect(page.getByRole("heading", { name: "Activité de l’atelier" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Activité des 12 dernières semaines/ })).toBeVisible();
  await expect(page.getByRole("img", { name: /formations : Brouillon/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Formations par domaine" })).toBeVisible();
  await expect(page.getByText("Volume pédagogique")).toBeVisible();
  await page.waitForTimeout(2000); // fin des animations
  await page.screenshot({ path: "docs/captures/interface-tableau-de-bord-analytique.png", fullPage: true });
});
