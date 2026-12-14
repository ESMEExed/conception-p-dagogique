// Parcours réel : lien magique via la boîte de test locale (Mailpit), navigation et accès par rôle.
// Prérequis : Supabase local démarré, `npm run seed:dev`, application construite (`npm run build`).
import { test, expect, type Page } from "@playwright/test";

const MAILPIT = "http://127.0.0.1:54324";

async function viderBoite() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE" });
}

async function lienMagique(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages } = await r.json();
    if (messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const lien = (msg.Text as string).match(/https?:\/\/\S+/)?.[0];
      if (lien) return lien.replace(/&amp;/g, "&");
    }
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error(`Aucun e-mail reçu pour ${email}`);
}

async function seConnecter(page: Page, role: string) {
  const email = `${role}@esme-forge.test`;
  await viderBoite();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail professionnelle").fill(email);
  await page.getByRole("button", { name: "Recevoir mon lien de connexion" }).click();
  await expect(page.getByRole("status")).toContainText("lien de connexion vient d’être envoyé");
  await page.goto(await lienMagique(email));
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
}

test("un visiteur non connecté est redirigé vers la connexion", async ({ page }) => {
  await page.goto("/programmes");
  await expect(page).toHaveURL(/\/connexion$/);
  await page.screenshot({ path: "docs/captures/etape1-connexion.png", fullPage: true });
});

test("une adresse inconnue reçoit la même réponse, sans e-mail", async ({ page }) => {
  await viderBoite();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail professionnelle").fill("inconnu@exemple.fr");
  await page.getByRole("button", { name: "Recevoir mon lien de connexion" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  const r = await (await fetch(`${MAILPIT}/api/v1/messages`)).json();
  expect(r.total).toBe(0);
});

test("admin : tableau de bord, administration et pondération", async ({ page }) => {
  await seConnecter(page, "admin");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  for (const l of ["Tableau de bord", "Cartographie", "Veille", "Idées", "Programmes", "Import", "Utilisateurs", "Réglages", "Journal"]) {
    await expect(nav.getByRole("link", { name: new RegExp(`^${l}`) })).toBeVisible();
  }
  await page.screenshot({ path: "docs/captures/etape1-tableau-de-bord.png", fullPage: true });

  await nav.getByRole("link", { name: "Réglages" }).click();
  await expect(page.getByText("100 / 100")).toBeVisible();
  await page.getByLabel(/Poids : Demande marché/).fill("30");
  await expect(page.getByRole("button", { name: "Enregistrer la pondération" })).toBeDisabled();
  await page.getByLabel(/Poids : Demande marché/).fill("20");
  await page.getByRole("button", { name: "Enregistrer la pondération" }).click();
  await expect(page.getByRole("status")).toContainText("Pondération enregistrée");
  await page.screenshot({ path: "docs/captures/etape1-reglages.png", fullPage: true });

  await nav.getByRole("link", { name: "Utilisateurs" }).click();
  await expect(page.getByRole("cell", { name: "formateur@esme-forge.test" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape1-utilisateurs.png", fullPage: true });

  await nav.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("cell", { name: "connexion" }).first()).toBeVisible();
});

test("formateur : accès limité à ses programmes", async ({ page }) => {
  await seConnecter(page, "formateur");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  await expect(nav.getByRole("link")).toHaveCount(3);
  await page.goto("/utilisateurs");
  await expect(page).toHaveURL(/\/\?refus=1$/);
  await expect(page.getByText("Cette page est réservée à un autre rôle.")).toBeVisible();
  await page.goto("/veille");
  await expect(page).toHaveURL(/refus=1/);
});

test("se déconnecter ramène à la page de connexion", async ({ page }) => {
  await seConnecter(page, "lecteur");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/connexion$/);
});

test("cartographie : l'offre par domaine, filtrable", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Cartographie" }).click();
  for (const f of ["Énergies & services", "Industrie", "Numérique", "Management de la transformation"]) {
    await expect(page.getByRole("heading", { name: f, level: 2 })).toBeVisible();
  }
  await expect(page.getByText("IA 100", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.screenshot({ path: "docs/captures/cartographie.png", fullPage: true });
  await page.getByRole("link", { name: "Idées" , exact: true }).last().click();
  await expect(page).toHaveURL(/voir=idee/);
  await expect(page.getByText("IA 100", { exact: true })).toHaveCount(0);
});
