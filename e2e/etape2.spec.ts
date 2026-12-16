// Étape 2 : rendu catalogue, exports PDF / Word et accès à la génération.
// La fiche IA 300 (transcrite du catalogue 2027, p. 34) sert de référence de rendu.
import { writeFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { seConnecter } from "./outils";

const avecCle = Boolean(process.env.ANTHROPIC_API_KEY);

test("la fiche IA 300 s'affiche au format fiche programme ESME et s'exporte en PDF et en Word", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/programmes");
  await page.getByRole("link", { name: /Exploitez pleinement l’IA générative/ }).click();
  await expect(page.getByTestId("fiche-ref")).toHaveText("IA 300");
  await expect(page.getByTestId("fiche-titre")).toHaveText("Exploitez pleinement l’IA générative grâce au prompt engineering");
  const fiche = page.getByTestId("fiche-programme");
  await expect(fiche).toContainText("Aucun prérequis n’est exigé");
  await expect(fiche).toContainText("Les objectifs opérationnels visés :", { ignoreCase: true });
  await expect(fiche).toContainText("Test de positionnement sur Queoval", { ignoreCase: true });
  await expect(fiche).toContainText("Aude Bosvieux");
  await expect(fiche).toContainText("NDA 11941432494");
  // Recto-verso au modèle « Fiche Prog » (fiche IA 100X21) : colonne d'informations pratiques et pied de page
  await expect(fiche.locator(".fiche-page")).toHaveCount(2);
  for (const bloc of ["Public concerné", "Prérequis", "Durée", "Modalités", "Tarif", "Intervenants", "Objectifs pédagogiques", "Méthodes pédagogiques",
    "Notre signature pédagogique", "Modalités d’évaluation", "Accessibilité", "Modalités et délais d’accès", "Lieu", "Programme"]) {
    await expect(fiche.getByRole("heading", { name: bloc, exact: true })).toBeVisible();
  }
  await expect(fiche).toContainText("½ journée (3,5 h)");
  await expect(fiche).toContainText(/Mise à jour : \p{L}+ \d{4}/u);
  await page.screenshot({ path: "docs/captures/etape2-programme.png", fullPage: true });

  const id = page.url().split("/").pop();
  await page.goto(`/impression/programmes/${id}`);
  await page.evaluate(() => document.fonts.ready);
  await fiche.screenshot({ path: "docs/captures/etape2-fiche-ia300.png" });
  // Pages A4 fixes (bordures toujours au même endroit) et aucun texte hors de son cadre
  await page.waitForFunction(() => document.documentElement.dataset.ficheAjustee === "1");
  const mesures = await page.evaluate(() => ({
    pages: [...document.querySelectorAll<HTMLElement>(".fiche-page")].map((p) => Math.round(p.getBoundingClientRect().height)),
    debordements: [...document.querySelectorAll<HTMLElement>("[data-ajuster]")].filter((z) => z.scrollHeight > z.clientHeight + 1).length,
  }));
  expect(mesures.pages).toEqual([1123, 1123]);
  expect(mesures.debordements).toBe(0);

  const pdf = await page.request.get(`/api/programmes/${id}/pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  const octetsPdf = await pdf.body();
  expect(octetsPdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(octetsPdf.toString("latin1")).toMatch(/\/Type\s*\/Pages[^>]*\/Count 2\b/);
  await writeFile("test-results/IA-300.pdf", octetsPdf);

  const docx = await page.request.get(`/api/programmes/${id}/docx`);
  expect(docx.status()).toBe(200);
  expect(docx.headers()["content-disposition"]).toContain("IA%20300");
  const octetsDocx = await docx.body();
  expect(octetsDocx.subarray(0, 2).toString()).toBe("PK");
  await writeFile("test-results/IA-300.docx", octetsDocx);

  // PowerPoint au modèle « Fiche Prog », bouton visible sur la fiche
  await page.goto(`/programmes/${id}`);
  await expect(page.getByRole("link", { name: "Exporter en PowerPoint" })).toHaveAttribute("href", `/api/programmes/${id}/pptx`);
  const pptx = await page.request.get(`/api/programmes/${id}/pptx`);
  expect(pptx.status()).toBe(200);
  expect(pptx.headers()["content-type"]).toBe("application/vnd.openxmlformats-officedocument.presentationml.presentation");
  expect(pptx.headers()["content-disposition"]).toContain(".pptx");
  const octetsPptx = await pptx.body();
  expect(octetsPptx.subarray(0, 2).toString()).toBe("PK");
  await writeFile("test-results/IA-300.pptx", octetsPptx);
});

test("un formateur n'accède ni à la création ni aux fiches qui ne lui sont pas attribuées", async ({ page }) => {
  await seConnecter(page, "formateur");
  await page.goto("/programmes/nouveau");
  await expect(page).toHaveURL(/\?refus=1$/);
  await page.goto("/programmes");
  await expect(page.getByText("Exploitez pleinement")).toHaveCount(0);
});

test("sans clé API, la génération est signalée indisponible", async ({ page }) => {
  test.skip(avecCle, "Une clé API est configurée");
  await seConnecter(page, "concepteur");
  await page.goto("/programmes/nouveau");
  await expect(page.getByText("la clé ANTHROPIC_API_KEY n’est pas configurée")).toBeVisible();
  await expect(page.getByRole("button", { name: "Générer la fiche" })).toBeDisabled();
});

test("génération réelle : « IA générative pour chefs de projet industriels »", async ({ page }) => {
  test.skip(!avecCle, "Nécessite ANTHROPIC_API_KEY (appel réel, payant)");
  test.setTimeout(8 * 60_000);
  await seConnecter(page, "concepteur");
  await page.goto("/programmes/nouveau");
  await page.getByLabel("Idée de formation").fill("IA générative pour chefs de projet industriels");
  await page.getByRole("button", { name: "Générer la fiche" }).click();
  await expect(page).toHaveURL(/\/programmes\/[0-9a-f-]{36}$/, { timeout: 7 * 60_000 });
  await expect(page.getByTestId("fiche-ref")).toHaveText(/^[A-Z]+ \d{3}$/);
  await page.screenshot({ path: "docs/captures/etape2-generation-programme.png", fullPage: true });
  const id = page.url().split("/").pop();
  await page.goto(`/impression/programmes/${id}`);
  await page.evaluate(() => document.fonts.ready);
  await page.getByTestId("fiche-programme").screenshot({ path: "docs/captures/etape2-fiche-generee.png" });
  const pdf = await page.request.get(`/api/programmes/${id}/pdf`);
  expect(pdf.status()).toBe(200);
  await writeFile("docs/captures/etape2-fiche-generee.pdf", await pdf.body());
});
