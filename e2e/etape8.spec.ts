// Étape 8 : pipeline PROMPT4 → PROMPT19 de bout en bout, exports (déroulé, quiz, Queoval) et
// consignes modifiables. Les sorties des 16 étapes sont posées en base (modèle simulé) : sans clé
// API sur ce serveur, l'exécution réelle est indisponible et l'interface le dit.
import { test, expect, type Page } from "@playwright/test";
import JSZip from "jszip";
import { seConnecter, service } from "./outils";
import { createHash } from "node:crypto";
import { sortieType } from "../tests/fixtures/pipeline";
import { ETAPES } from "../src/lib/pipeline/etapes";

const TYPES: Record<number, string> = { 15: "deroule", 16: "quiz_positionnement", 17: "quiz_acquis" };

let programmeId: string;
// Le tableau du déroulé (8 colonnes) se lit à partir de 1600 px de large
test.use({ viewport: { width: 1600, height: 1000 } });

async function nettoyer() {
  if (programmeId) await service.from("pipeline_etapes").delete().eq("programme_id", programmeId).like("etape", "PROMPT%");
  await service.from("pipeline_prompts").delete().neq("code", "");
}

test.beforeAll(async () => {
  const { data } = await service.from("programmes").select("id").eq("ref", "IA 300").single();
  programmeId = data!.id;
  await nettoyer();
  const lignes = Array.from({ length: 16 }, (_, i) => {
    const n = i + 4;
    return {
      programme_id: programmeId,
      etape: `PROMPT${n}`,
      ordre: n,
      statut: "termine",
      sortie: sortieType(TYPES[n] ?? "texte", `PROMPT${n}`),
      controles: { erreurs: [], alertes: [] },
      modele: "simulation e2e",
      // Empreinte de la consigne brouillon utilisée (même calcul que l'application)
      empreinte_prompt: createHash("sha256").update(ETAPES[i].brouillon.trim()).digest("hex").slice(0, 16),
      termine_le: new Date().toISOString(),
    };
  });
  const { error } = await service.from("pipeline_etapes").insert(lignes);
  if (error) throw new Error(error.message);
});
test.afterAll(nettoyer);

async function telecharger(page: Page, nom: string | RegExp) {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: nom }).click()]);
  const chemin = await dl.path();
  const fs = await import("node:fs/promises");
  return { nom: dl.suggestedFilename(), zip: await JSZip.loadAsync(await fs.readFile(chemin!)) };
}
const feuille = (zip: JSZip, n: number) => zip.file(`xl/worksheets/sheet${n}.xml`)!.async("string");

test("pipeline complet : sorties visibles, déroulé et quiz exportés, correction puis étapes à relancer", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${programmeId}`);
  await page.getByRole("link", { name: "Pipeline de conception" }).click();
  await expect(page.getByRole("heading", { name: "Pipeline de conception" })).toBeVisible();
  await expect(page.getByTestId("avancement")).toHaveText("16 / 16");
  await expect(page.getByText("Exécution indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée")).toBeVisible();
  await expect(page.getByText("16 étape(s) sur 16 utilisent encore une consigne brouillon")).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape8-pipeline.png" });

  // Déroulé détaillé rendu en tableau
  const deroule = page.locator("details#PROMPT15");
  await deroule.locator(":scope > summary").click();
  await expect(deroule.getByRole("columnheader", { name: "Méthodes et activités" })).toBeVisible();
  await expect(deroule.getByText("Jour 1 - Module 1 (1ère demi-journée)", { exact: true })).toBeVisible();
  await deroule.screenshot({ path: "docs/captures/etape8-deroule.png" });

  const d = await telecharger(page, "Déroulé (Excel)");
  expect(d.nom).toMatch(/^D.roul. - IA 300 Exploitez/);
  const xml = await feuille(d.zip, 1);
  expect(xml).toContain("FORMATION :");
  expect(xml).toContain("JOUR J - 3 jours");
  expect(xml).toContain("Modalité de suivi et d'évaluation");

  const q = await telecharger(page, "Quiz (Excel)");
  const wb = await q.zip.file("xl/workbook.xml")!.async("string");
  expect(wb).toContain('name="Positionnement J-3"');
  expect(wb).toContain('name="Évaluation des acquis"');

  // Correction à la main de PROMPT11 : les étapes suivantes passent « à relancer »
  const p11 = page.locator("details#PROMPT11");
  await p11.locator(":scope > summary").click();
  await p11.getByRole("button", { name: "Corriger à la main" }).click();
  await p11.getByLabel("Analyse").fill("### Activités revues par l’équipe\nChaque module alterne démonstration et atelier en binôme sur un cas apporté par les participants.");
  await p11.getByRole("button", { name: "Enregistrer la correction" }).click();
  await expect(p11.getByText("Correction enregistrée. 8 étape(s) suivante(s) à relancer.")).toBeVisible();
  await expect(page.getByTestId("avancement")).toHaveText("8 / 16");
  await expect(p11.getByText("Corrigée à la main")).toBeVisible();
  await expect(page.locator("details#PROMPT12")).toHaveAttribute("data-statut", "obsolete");
  await expect(page.getByText("Déroulé : PROMPT15 à terminer")).toBeVisible();

  // Garder PROMPT12 telle quelle ; sans clé, aucune exécution n'est possible
  const p12 = page.locator("details#PROMPT12");
  await expect(p12.getByRole("button", { name: "Relancer l’étape" })).toBeDisabled();
  await p12.getByRole("button", { name: "Garder telle quelle" }).click();
  await expect(page.getByTestId("avancement")).toHaveText("9 / 16");
  await expect(p12).toHaveAttribute("data-statut", "termine");
});

test("consignes : l'admin remplace un brouillon, puis revient au brouillon livré", async ({ page }) => {
  await seConnecter(page, "admin");
  await page.goto("/reglages");
  await page.getByRole("link", { name: "Modifier les consignes" }).click();
  await expect(page.getByText("16 consigne(s) sur 16")).toBeVisible();
  const form = page.getByRole("form", { name: "Consigne PROMPT9" });
  await form.getByLabel(/Consigne de PROMPT9/).fill("Découpe la formation en modules d’une demi-journée (texte PROMPT9 de l’équipe).");
  await form.getByLabel("Modèle").selectOption("courant");
  await form.getByLabel("Texte définitif (n’est plus un brouillon)").check();
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByText("Consigne enregistrée.")).toBeVisible();
  await expect(page.getByText("15 consigne(s) sur 16")).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape8-consignes.png", fullPage: false });

  // La page du pipeline signale la consigne modifiée depuis l'exécution
  await page.goto(`/programmes/${programmeId}/pipeline`);
  const p9 = page.locator("details#PROMPT9");
  await p9.locator(":scope > summary").click();
  await expect(p9.getByText("La consigne de cette étape a été modifiée depuis sa dernière exécution.")).toBeVisible();

  await page.goto("/reglages/pipeline");
  await page.getByRole("form", { name: "Consigne PROMPT9" }).getByRole("button", { name: "Revenir au brouillon livré" }).click();
  await expect(page.getByText("16 consigne(s) sur 16")).toBeVisible();
});

test("export Queoval : onglets du modèle de reprise ; réservé à l'équipe", async ({ page, request }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/programmes");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exporter" }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^ESME-Forge-Queoval-publie-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const fs = await import("node:fs/promises");
  const zip = await JSZip.loadAsync(await fs.readFile((await dl.path())!));
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  expect(wb).toContain('name="Reprise catégorie"');
  expect(wb).toContain('name="Reprise Produits"');
  const produits = await feuille(zip, 2);
  expect(produits).toContain("Clé unique Produit");
  expect(produits).toContain("IA300");
  expect(produits).toContain("Exploitez pleinement l’IA générative grâce au prompt engineering");

  // Sans session : refusé
  expect((await request.get("/programmes/export-queoval", { maxRedirects: 0 })).status()).not.toBe(200);
});

test("formateur et lecteur : pas d'export Queoval ni d'exécution", async ({ page }) => {
  await seConnecter(page, "formateur");
  await page.goto("/programmes");
  await expect(page.getByRole("button", { name: "Exporter" })).toHaveCount(0);
  const r = await page.request.get("/programmes/export-queoval");
  expect(r.status()).toBe(403);

  await seConnecter(page, "lecteur");
  await page.goto(`/programmes/${programmeId}/pipeline`);
  await expect(page.getByTestId("avancement")).toBeVisible();
  await expect(page.getByRole("button", { name: /Lancer|Relancer|Enchaîner/ })).toHaveCount(0);
});
