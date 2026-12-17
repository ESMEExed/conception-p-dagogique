// Formations : liste filtrable (en conception/publiées, inter/intra, nom, domaine), accès direct, suppression ;
// fiche en rubriques (fiche, déroulé, support de cours, exercices) ; support prêt
// téléchargeable ; dépôt de ses propres fichiers.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";
import { readFileSync } from "node:fs";
import { MEMO, PARTIE_SUPPORT } from "../tests/fixtures/livrables";
import { supportFormateurPptx } from "../tests/fixtures/support-formateur";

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
  await page.getByRole("group", { name: "Type" }).getByRole("radio", { name: "Toutes", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toBeVisible();

  // État : en conception ou publiées
  await service.from("programmes").update({ statut: "publie" }).eq("id", id);
  await page.getByRole("radio", { name: "Publiées", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/etat=publiee/);
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toHaveCount(0);
  await page.getByRole("radio", { name: "En conception", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toHaveCount(0);
  await page.screenshot({ path: "docs/captures/formations-etat.png", fullPage: true, animations: "disabled" });
  await service.from("programmes").update({ statut: "brouillon" }).eq("id", id);

  // Livrables : avec ou sans support de cours
  await page.goto("/programmes?q=e2e%20formation");
  await page.getByLabel("Support de cours").selectOption("avec");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page).toHaveURL(/support=avec/);
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toHaveCount(0);
  const ligne = page.getByRole("row").filter({ hasText: "E2E Formation prompt engineering" });
  await expect(ligne.getByText("Support : oui")).toBeAttached();
  await expect(ligne.getByText("Mémo : oui")).toBeAttached();
  await expect(ligne.getByText("Exercices : non")).toBeAttached();
  await expect(ligne.getByTitle("Déroulé : oui (de départ)")).toBeAttached();
  await page.getByLabel("Support de cours").selectOption("sans");
  await page.getByLabel("Fiche programme").selectOption("avec");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "E2E Formation prompt engineering" })).toHaveCount(0);
  await page.screenshot({ path: "docs/captures/formations-livrables.png", animations: "disabled" });

  // Tableau de bord : formations publiées en premier, livrables par formation
  await page.goto("/");
  const kpi = page.getByRole("link", { name: /Formations publiées/ });
  await expect(kpi).toBeVisible();
  const { count: publiees } = await service.from("programmes").select("id", { count: "exact", head: true }).eq("statut", "publie");
  await expect(kpi).toContainText(String(publiees));
  await expect(page.getByRole("heading", { name: "Livrables par formation" })).toBeVisible();
  await page.getByText("Voir le détail formation par formation").click();
  await expect(page.getByRole("row").filter({ hasText: "E2E Formation prompt engineering" }).getByText("Support : oui")).toBeAttached();
  await page.getByRole("heading", { name: "Livrables par formation" }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("link", { name: /de départ/ }).first()).toBeVisible();
  await page.screenshot({ path: "docs/captures/tableau-de-bord-livrables.png", animations: "disabled" });
  await page.getByRole("link", { name: /^Sans \(/ }).nth(2).click();
  await expect(page).toHaveURL(/support=sans/);
  await expect(page.getByRole("link", { name: "E2E Formation intra à supprimer" })).toBeVisible();

  await page.goto("/programmes?q=e2e%20formation");
  await page.screenshot({ path: "docs/captures/formations-liste.png", fullPage: true, animations: "disabled" });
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
  // Diaporama du support, consultable sans téléchargement
  await page.getByRole("button", { name: /Voir le diaporama/ }).click();
  const diaporama = page.getByRole("dialog", { name: /Support de cours/ });
  await expect(diaporama.getByTestId("diapositive")).toContainText("Support de cours");
  await page.keyboard.press("ArrowRight");
  await expect(diaporama.getByTestId("diapositive")).toContainText("Sommaire");
  await diaporama.getByRole("button", { name: /Cinq composantes d’un prompt efficace/ }).first().click();
  await diaporama.getByRole("button", { name: "Notes du formateur" }).click();
  await page.screenshot({ path: "docs/captures/formation-diaporama.png" });
  await diaporama.getByRole("button", { name: "Fermer l’aperçu" }).click();
  await expect(diaporama).toBeHidden();
  // La fiche mémo PDF s'affiche dans l'interface (servie « inline »)
  const apercuMemo = await page.request.get(`/api/programmes/${id}/livrables/memo?format=pdf&apercu=1`);
  expect(apercuMemo.headers()["content-disposition"]).toMatch(/^inline/);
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

test("support du formateur : point de départ au choix, version finale, mémo et déroulé en PDF ESME", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/support`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Déposer un fichier – Vos propres fichiers").setInputFiles({
    name: "Support formateur.pptx", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", buffer: await supportFormateurPptx(),
  });
  await expect(page.getByRole("listitem").filter({ hasText: "Support formateur.pptx" }).getByRole("link", { name: "Télécharger" })).toBeVisible();

  // Point de départ : le support du formateur, remis au graphisme ESME puis étoffé
  const depart = page.getByRole("group", { name: "Point de départ" });
  await depart.getByRole("radio", { name: /Partir de ce cours ou de ces notes.*Support formateur\.pptx/ }).check();
  await page.getByRole("radio", { name: /Mettre au format ESME et étoffer/ }).check();
  await expect(page.getByRole("button", { name: "Mettre au format ESME et étoffer" })).toBeVisible();
  await page.getByRole("radio", { name: /Créer un vrai support à partir de mes notes/ }).check();
  await expect(page.getByRole("button", { name: "Créer un vrai support à partir de mes notes" })).toBeVisible();
  await page.getByRole("radio", { name: /^Mettre au format ESME Le cours/ }).check();
  await expect(page.getByRole("button", { name: "Mettre au format ESME", exact: true })).toBeVisible();

  // Le cours déposé se consulte dans l'interface, diapositive par diapositive
  await page.getByRole("listitem").filter({ hasText: "Support formateur.pptx" }).getByRole("button", { name: "Voir" }).click();
  const apercu = page.getByRole("dialog", { name: "Support formateur.pptx" });
  await expect(apercu.getByTestId("diapositive")).toBeVisible();
  await expect(apercu.getByText("Page 1")).toBeVisible();
  await apercu.getByRole("button", { name: "Fermer l’aperçu" }).click();

  // De simples notes texte peuvent aussi servir de point de départ
  await page.getByLabel("Déposer un fichier – Vos propres fichiers").setInputFiles({
    name: "Mes notes.md", mimeType: "text/markdown", buffer: Buffer.from("# Introduction\nLes cinq composantes d'un prompt\n\n# Atelier\nRéécrire trois mails clients"),
  });
  await expect(depart.getByRole("radio", { name: /Mes notes\.md/ })).toBeVisible();
  await page.screenshot({ path: "docs/captures/formation-support-formateur.png", fullPage: true });

  // Support déjà prêt : marqué « version finale »
  await page.getByRole("button", { name: "Marquer Support formateur.pptx comme version finale" }).click();
  await expect(page.getByText("Version finale déposée")).toBeVisible();
  const final = page.waitForEvent("download");
  await page.getByRole("link", { name: "Télécharger la version finale" }).click();
  expect((await final).suggestedFilename()).toBe("Support formateur.pptx");

  // Fiche mémo en PDF au graphisme ESME
  const memo = page.waitForEvent("download");
  await page.getByRole("link", { name: /^Fiche mémo PDF au graphisme ESME/ }).click();
  const fichierMemo = await memo;
  await fichierMemo.saveAs("test-results/fiche-memo-esme.pdf");
  expect(fichierMemo.suggestedFilename()).toMatch(/Fiche mémo\.pdf$/);
  expect(readFileSync((await fichierMemo.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await page.goto(`/impression/programmes/${id}/memo`);
  await expect(page.getByRole("heading", { name: MEMO.titre })).toBeVisible();
  await page.screenshot({ path: "docs/captures/fiche-memo-esme.png", fullPage: true });

  // Déroulé en PDF au graphisme ESME (A4 paysage)
  await page.goto(`/programmes/${id}/deroule`);
  const deroule = page.waitForEvent("download");
  await page.getByRole("link", { name: "Télécharger (PDF ESME)" }).click();
  const fichierDeroule = await deroule;
  await fichierDeroule.saveAs("test-results/deroule-esme.pdf");
  expect(fichierDeroule.suggestedFilename()).toMatch(/^Déroulé.*\.pdf$/);
  const pdf = readFileSync((await fichierDeroule.path())!).toString("latin1");
  expect(pdf.startsWith("%PDF-")).toBe(true);
  // A4 paysage : 842 × 595 points
  const [, , largeur, hauteur] = pdf.match(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/)!.slice(1).map(Number);
  expect([Math.round(largeur), Math.round(hauteur)]).toEqual([842, 595]);
  await page.goto(`/impression/programmes/${id}/deroule`);
  await expect(page.getByRole("heading", { name: "Jour 1 - Module 1 (1ère demi-journée)" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/deroule-esme.png", fullPage: true });
});
