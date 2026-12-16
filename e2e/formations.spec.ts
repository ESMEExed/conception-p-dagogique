// Formations : liste filtrable (inter/intra, nom, domaine), accès direct, suppression ;
// fiche en rubriques (fiche, déroulé, support de cours, exercices) ; support prêt
// téléchargeable ; dépôt de ses propres fichiers.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";
import { MEMO, PARTIE_SUPPORT } from "../tests/fixtures/livrables";

let id: string, idIntra: string;
test.beforeAll(async () => {
  await supprimerProgrammesTest();
  ({ id } = await creerProgrammeTest("E2E Formation prompt engineering"));
  ({ id: idIntra } = await creerProgrammeTest("E2E Formation intra à supprimer"));
  await service.from("programmes").update({ dispositifs: ["inter"] }).eq("id", id);
  await service.from("programmes").update({ dispositifs: ["intra"] }).eq("id", idIntra);
  const plan = [1, 2].map((n) => ({ titre: `Jour 1 - Module ${n}`, duree_heures: 3.5, objectifs: [], contenus: [], methodes: [], cible: 32 }));
  await service.from("programme_livrables").insert([
    { programme_id: id, type: "support", statut: "pret", plan, parties: [PARTIE_SUPPORT, PARTIE_SUPPORT] },
    { programme_id: id, type: "memo", statut: "pret", plan: [{ ...plan[0], titre: "Fiche mémo", cible: 1 }], parties: [MEMO] },
  ]);
});
test.afterAll(async () => {
  const { data: f } = await service.storage.from("livrables").list(id);
  if (f?.length) await service.storage.from("livrables").remove(f.map((x) => `${id}/${x.name}`));
  await supprimerProgrammesTest();
});

test("la liste des formations se filtre par type et par nom, et mène à une formation", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "Formations" }).click();
  await expect(page.getByRole("heading", { name: "Formations", level: 1 })).toBeVisible();
  await page.getByPlaceholder("Tapez un nom ou une référence").fill("e2e formation");
  await page.getByRole("radio", { name: "Intra", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toHaveCount(0);
  await page.getByRole("radio", { name: "Toutes", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/formations-liste.png", fullPage: true });
});

test("une formation se supprime après confirmation", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/programmes?q=e2e");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Supprimer la formation E2E Formation intra à supprimer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toHaveCount(0);
  const { count } = await service.from("programmes").select("id", { count: "exact", head: true }).eq("id", idIntra);
  expect(count).toBe(0);
});

test("la formation s'organise en rubriques ; le support prêt se télécharge ; on dépose ses fichiers", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}`);
  const onglets = page.getByRole("navigation", { name: "Rubriques de la formation" });
  for (const r of ["Fiche programme", "Déroulé pédagogique", "Support de cours", "Exercices"]) await expect(onglets.getByRole("link", { name: r })).toBeVisible();
  await onglets.getByRole("link", { name: "Support de cours" }).click();
  await expect(page.getByText("Prêt", { exact: true })).toBeVisible();
  await expect(page.getByText("Cinq composantes d’un prompt efficace").first()).toBeVisible();
  const telechargement = page.waitForEvent("download");
  await page.getByRole("link", { name: /Présentation PowerPoint/ }).click();
  expect((await telechargement).suggestedFilename()).toMatch(/\.pptx$/);

  await page.getByLabel("Déposer un fichier – Vos propres fichiers").setInputFiles({ name: "Mon support.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") });
  const depose = page.getByRole("listitem").filter({ hasText: "Mon support.pdf" }).getByRole("link", { name: "Télécharger" });
  await expect(depose).toBeVisible();
  await page.screenshot({ path: "docs/captures/formation-support.png", fullPage: true });
  const fichier = page.waitForEvent("download");
  await depose.click();
  expect((await fichier).suggestedFilename()).toBe("Mon support.pdf");

  await onglets.getByRole("link", { name: "Exercices" }).click();
  await expect(page.getByRole("button", { name: /Générer les exercices/ })).toBeVisible();
});
