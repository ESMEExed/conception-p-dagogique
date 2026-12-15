// Déroulé pédagogique de départ : visible depuis la fiche, construit sans IA, téléchargeable en Excel.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, supprimerProgrammesTest } from "./outils";

let id: string;
test.beforeAll(async () => {
  await supprimerProgrammesTest();
  ({ id } = await creerProgrammeTest("E2E Déroulé de départ"));
});
test.afterAll(supprimerProgrammesTest);

test("le déroulé de départ s'affiche depuis la fiche et se télécharge en Excel", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}`);
  await page.getByRole("link", { name: "Déroulé pédagogique" }).click();
  await expect(page.getByText("Déroulé de départ", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "JOUR J - 3 jours" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jour 1 - Module 1 (1ère demi-journée)" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "09h00 - 09h30" })).toBeVisible();
  await expect(page.getByText(/Quiz d’évaluation des acquis/).first()).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("link", { name: "Télécharger (Excel)" }).click();
  expect((await telechargement).suggestedFilename()).toMatch(/^Déroulé.*\.xlsx$/);
});
