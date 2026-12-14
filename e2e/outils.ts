// Connexion réelle par lien magique, via la boîte de test locale (Mailpit).
import { expect, type Page } from "@playwright/test";

export const MAILPIT = "http://127.0.0.1:54324";

export async function viderBoite() {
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

export async function seConnecter(page: Page, role: string) {
  const email = `${role}@esme-forge.test`;
  await viderBoite();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail professionnelle").fill(email);
  await page.getByRole("button", { name: "Recevoir mon lien de connexion" }).click();
  await expect(page.getByRole("status")).toContainText("lien de connexion vient d’être envoyé");
  await page.goto(await lienMagique(email));
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
}
