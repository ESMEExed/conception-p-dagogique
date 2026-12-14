// Page « État du déploiement » : contrôles de configuration, réservée à l'admin, sans secret affiché.
import { test, expect } from "@playwright/test";
import { seConnecter } from "./outils";

test("admin : état du déploiement depuis les réglages", async ({ page }) => {
  await seConnecter(page, "admin");
  await page.goto("/reglages");
  await page.getByRole("link", { name: "État du déploiement" }).click();
  await expect(page.getByRole("heading", { name: "État du déploiement" })).toBeVisible();
  await expect(page.locator('[data-controle="base"]')).toHaveAttribute("data-niveau", "ok");
  await expect(page.locator('[data-controle="admins"]')).toHaveAttribute("data-niveau", "ok");
  await expect(page.locator('[data-controle="supabase"]')).toHaveAttribute("data-niveau", "ok");
  await expect(page.locator('[data-controle="site"]')).toHaveAttribute("data-niveau", "ok");
  // En local, les comptes de démonstration sont normaux : pas d'alerte
  await expect(page.locator('[data-controle="demo"]')).toHaveCount(0);
  await expect(page.getByTestId("bilan-deploiement")).not.toContainText("bloquant");
  const texte = await page.locator("main").innerText();
  expect(texte).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/);
  expect(texte).not.toMatch(/sk-ant-/);
  await page.screenshot({ path: "docs/captures/deploiement-etat.png" });
});

test("concepteur : pas d'accès à l'état du déploiement", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/reglages/deploiement");
  await expect(page.getByRole("heading", { name: "État du déploiement" })).toHaveCount(0);
});
