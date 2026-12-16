// Habillage de l'application : recherche rapide (Ctrl K), menu réductible, tableau de bord.
import { test, expect } from "@playwright/test";
import { seConnecter } from "./outils";

test("recherche rapide : Ctrl K ouvre la palette, une formation s'ouvre au clavier", async ({ page }) => {
  await seConnecter(page, "admin");
  await expect(page.getByRole("heading", { level: 1, name: /^Bonjour/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Actions rapides" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200); // fin du défilement des compteurs
  await page.screenshot({ path: "docs/captures/interface-tableau-de-bord.png" });

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Recherche rapide" });
  await expect(palette).toBeVisible();
  await palette.getByRole("combobox", { name: "Rechercher" }).fill("IA 1");
  const formation = palette.getByRole("option").filter({ hasText: /IA 1\d\d/ }).first();
  await expect(formation).toBeVisible();
  await page.waitForTimeout(400); // fin de l'animation d'apparition
  await page.screenshot({ path: "docs/captures/interface-recherche.png" });
  // Les pages de la navigation sont aussi proposées, sans tenir compte des accents
  await palette.getByRole("combobox").fill("reglages");
  await expect(palette.getByRole("option", { name: /Réglages/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/reglages$/);
  await expect(palette).toBeHidden();

  // Échap ferme la palette
  await page.getByRole("button", { name: /Rechercher une formation/ }).click();
  await expect(palette).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
});

test("le menu se réduit aux pictogrammes et s'en souvient", async ({ page }) => {
  await seConnecter(page, "admin");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Réduire le menu" }).click();
  await expect(page.locator("aside")).toHaveAttribute("data-replie", "oui");
  // Les liens gardent leur nom accessible une fois réduits
  await expect(nav.getByRole("link", { name: "Formations" })).toBeVisible();
  await page.reload();
  await expect(page.locator("aside")).toHaveAttribute("data-replie", "oui");
  await page.getByRole("button", { name: "Déplier le menu" }).click();
  await expect(page.locator("aside")).toHaveAttribute("data-replie", "non");
});
