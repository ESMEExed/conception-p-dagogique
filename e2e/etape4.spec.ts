// Étape 4 : import Excel / PDF / Word, correspondance des colonnes, aperçu, création des programmes.
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { ficheVersDocx } from "../src/lib/export/docx";
import { FICHE_IA_300 } from "../src/lib/fiche/exemples";
import { seConnecter, service } from "./outils";

const SOURCES = path.resolve("sources");
const FICHIERS = ["Catalogue IA Robotique ESME 2027 tableau.xlsx", "ESME-EE Catalogue 2027.pdf", "E2E fiche.docx"];

/** Supprime les imports de test et les programmes qu'ils ont créés. */
async function nettoyer() {
  const { data: imports } = await service.from("imports").select("id").in("fichier", FICHIERS);
  const ids = (imports ?? []).map((i) => i.id);
  if (!ids.length) return;
  const { data: lignes } = await service.from("import_lignes").select("objet_cree_id").in("import_id", ids).not("objet_cree_id", "is", null);
  const programmes = (lignes ?? []).map((l) => l.objet_cree_id as string);
  if (programmes.length) await service.from("programmes").delete().in("id", programmes);
  await service.from("imports").delete().in("id", ids);
}

test.beforeAll(nettoyer);
test.afterAll(nettoyer);

async function deposer(page: Page, fichier: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.goto("/import");
  await page.getByLabel("Fichier à importer").setInputFiles(typeof fichier === "string" ? path.join(SOURCES, fichier) : fichier);
  await page.getByRole("button", { name: "Lire le fichier" }).click();
  await page.waitForURL(/\/import\/[0-9a-f-]{36}$/);
}

/** Décoche tout, puis coche les lignes voulues (par leur numéro). */
async function selectionner(page: Page, numeros: number[]) {
  for (const c of await page.getByRole("checkbox").all()) await c.uncheck();
  for (const n of numeros) await page.getByRole("checkbox", { name: `Importer la ligne ${n}`, exact: true }).check();
}

test("Excel : feuille détectée, correspondance des colonnes, import en brouillon", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await deposer(page, FICHIERS[0]);

  await expect(page.getByLabel("Feuille du classeur")).toHaveValue("Catalogue 2027");
  await expect(page.getByText("En-têtes lus en ligne 2.")).toBeVisible();
  await expect(page.getByLabel("Champ pour la colonne Formation")).toHaveValue("titre");
  await expect(page.getByLabel("Champ pour la colonne Durée (h)")).toHaveValue("duree_heures");

  // Sans thématique par défaut, les lignes sans réf. reconnue sont en erreur ; on choisit IA
  await page.getByLabel("Thématique si non déduite").selectOption("IA");
  await page.getByLabel("Catalogue par défaut").selectOption("niche");
  await page.getByRole("button", { name: "Mettre à jour l’aperçu" }).click();
  await expect(page.getByLabel("Thématique si non déduite")).toHaveValue("IA");
  await expect(page.getByRole("cell", { name: "Erreur", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "docs/captures/etape4-correspondance.png", fullPage: true });

  const premiere = page.getByRole("checkbox").first();
  const numero = Number(await premiere.getAttribute("value"));
  const titre = (await page.locator("tr", { has: premiere }).locator("td").nth(3).innerText()).trim();
  await selectionner(page, [numero]);
  await page.getByRole("button", { name: "Importer les lignes cochées" }).click();
  await expect(page.getByRole("status")).toContainText("1 programme(s) créé(s)");

  await page.getByRole("link", { name: titre }).click();
  await expect(page.getByRole("heading", { name: titre })).toBeVisible();
  const { data } = await service.from("programmes").select("statut, origine, catalogue, thematique").eq("titre", titre).single();
  expect(data).toEqual({ statut: "brouillon", origine: "import", catalogue: "niche", thematique: "IA" });
});

test("PDF du catalogue : une fiche par page, doublons repérés, fiche fidèle", async ({ page }) => {
  test.setTimeout(120_000);
  await seConnecter(page, "concepteur");
  await deposer(page, FICHIERS[1]);

  await expect(page.getByRole("heading", { name: "Import : ESME-EE Catalogue 2027.pdf" })).toBeVisible();
  // IA 300 est déjà dans Forge (jeu de démonstration) : doublon, non coché
  const ia300 = page.locator("tr", { hasText: "IA 300" });
  await expect(ia300.getByText("Doublon")).toBeVisible();
  const apercu = page.locator("form", { has: page.getByRole("button", { name: "Importer les lignes cochées" }) });
  await expect(apercu.locator("tbody tr")).toHaveCount(48);
  const doublons = await apercu.locator("tbody tr", { hasText: "Doublon" }).count();
  expect(doublons).toBeGreaterThanOrEqual(1);
  await expect(page.getByRole("checkbox")).toHaveCount(48 - doublons);

  // On importe IA 310 (p. 35) et PROJ 100 (p. 53)
  await selectionner(page, [35, 53]);
  await page.getByRole("button", { name: "Importer les lignes cochées" }).click();
  await expect(page.getByRole("status")).toContainText("2 programme(s) créé(s)");
  await page.screenshot({ path: "docs/captures/etape4-apercu-pdf.png", fullPage: true });

  await page.getByRole("link", { name: "Renforcez votre prospection commerciale avec l’IA" }).click();
  const fiche = page.getByTestId("fiche-catalogue");
  await expect(fiche).toContainText("IA 310");
  await expect(fiche).toContainText("Commerciaux, chargés d’affaires");
  await expect(fiche).toContainText("Auto-positionnement individuel initial.");
  await expect(fiche).toContainText(/prompt engineering/i);
  await fiche.screenshot({ path: "docs/captures/etape4-ia310-importee.png" });

  // La cartographie renvoie de la fiche du catalogue vers le programme importé
  await page.goto("/cartographie?voir=catalogue");
  const puce = page.getByRole("link", { name: /Renforcez votre prospection commerciale avec l.IA/ });
  await puce.click();
  await expect(page.getByTestId("fiche-ref")).toHaveText("IA 310");
});

test("Word : relecture d'une fiche au format ESME", async ({ page }) => {
  const titre = "E2E Exploitez l’IA générative au quotidien";
  const buffer = await ficheVersDocx(
    { ...FICHE_IA_300, titre },
    null,
    "Intelligence artificielle",
    { couleur_bandeau: "#6A2B62", couleur_titre: "#FFFFFF", couleur_cartouche: "#F4ABBF", couleur_ref: "#EB63A0", couleur_plus: "#EB63A0" },
    { contact: "", referente_handicap: "Aude Bosvieux", contact_handicap: "", nda: "11941432494", nda_mention: "" },
  );
  await seConnecter(page, "concepteur");
  await deposer(page, { name: FICHIERS[2], mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer });

  const ligne = page.locator("tr", { hasText: titre });
  await expect(ligne.getByText("Prête")).toBeVisible();
  await expect(ligne.getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Importer les lignes cochées" }).click();
  await expect(page.getByRole("status")).toContainText("1 programme(s) créé(s)");
  await page.getByRole("link", { name: titre }).click();
  await expect(page.getByTestId("fiche-catalogue")).toContainText("La méthode R·C·T·F·C·E");
});

test("un formateur n'a pas accès à l'import", async ({ page }) => {
  await seConnecter(page, "formateur");
  await page.goto("/import");
  await expect(page).toHaveURL(/refus=1/);
});
