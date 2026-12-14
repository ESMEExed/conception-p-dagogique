// Étape 5 : idéation — saisie notée, règles d'exclusion, statut, développement en programme, export Excel.
import { readFile } from "node:fs/promises";
import readXlsxFile from "read-excel-file/node";
import { test, expect } from "@playwright/test";
import { seConnecter, service } from "./outils";

const PREFIXE = "E2E Idée";

async function nettoyer() {
  await service.from("programmes").delete().like("titre", `${PREFIXE}%`);
  await service.from("idees").delete().like("titre", `${PREFIXE}%`);
}
test.beforeAll(nettoyer);
test.afterAll(nettoyer);

test("saisie d'une idée notée, statut, brouillon de fiche et cartographie", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/idees");
  await expect(page.getByRole("link", { name: "IA générative pour chefs de projet industriels (démo)" })).toBeVisible();

  await page.getByRole("link", { name: "Saisir une idée" }).click();
  await page.getByLabel("Intitulé").fill(`${PREFIXE} Pilotez la décarbonation des sites industriels`);
  await page.getByLabel("Description").fill("Bilan carbone, leviers d’efficacité énergétique et feuille de route de décarbonation d’un site.");
  await page.getByLabel("Socle : besoin large et récurrent").check();
  await page.locator("select[name=enjeu]").selectOption("Transition énergétique");
  await page.locator("select[name=secteur]").selectOption("Industrie");
  await page.locator("select[name=thematique]").selectOption("ENRJ");
  await page.getByLabel("Durée indicative").fill("2 jours");
  await page.getByLabel("Public cible").fill("Responsables énergie et directeurs de site");
  await page.getByLabel("Intra-entreprise").check();
  await page.getByLabel("Argument 1", { exact: true }).fill("Décret tertiaire et obligations d’audit énergétique.");
  await page.getByLabel("Argument 2", { exact: true }).fill("Demande forte des sites industriels franciliens.");
  await page.getByLabel("Risques et points de vigilance").fill("Offre concurrente abondante\nIntervenants à sécuriser");

  const notes = { Alignement: 18, "Demande marché": 15, Urgence: 13, Différenciation: 8, "Faisabilité ESME": 14, Finançabilité: 7 };
  for (const [critere, note] of Object.entries(notes)) await page.getByLabel(new RegExp(`^Note ${critere}`)).fill(String(note));
  await page.getByLabel(/^Justification Urgence/).fill("Décret tertiaire : obligations datées.");
  await expect(page.getByTestId("total-saisi")).toHaveText("75");

  await page.getByRole("button", { name: "Enregistrer l’idée" }).click();
  await page.waitForURL(/\/idees\/[0-9a-f-]{36}$/);
  const url = page.url();
  await expect(page.getByTestId("score-total")).toContainText("75");
  await expect(page.getByRole("img", { name: /^Urgence réglementaire.*: 13 sur 15$/ })).toBeVisible();
  await expect(page.getByText("Décret tertiaire : obligations datées.")).toBeVisible();
  await expect(page.getByText("Intervenants à sécuriser")).toBeVisible();

  await page.getByRole("button", { name: "Retenir" }).click();
  await expect(page.getByText("Retenue", { exact: true })).toBeVisible();

  // La cartographie montre l'idée sous sa thématique, avec un lien vers sa fiche
  await page.goto("/cartographie?voir=idee");
  const lien = page.getByRole("link", { name: /Pilotez la décarbonation des sites industriels/ });
  await expect(lien).toHaveAttribute("href", url.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByText("Excel et Power BI pour managers (démo)")).toHaveCount(0); // idée rejetée : hors carte

  // Développer en programme sans IA : brouillon de fiche relié à l'idée
  await page.goto(url);
  await page.getByRole("button", { name: "Créer un brouillon de fiche" }).click();
  await page.waitForURL(/\/programmes\/[0-9a-f-]{36}\/editer$/);
  await page.goto(url);
  await expect(page.getByText("Développée en programme").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /ENRJ \d{3} · E2E Idée Pilotez la décarbonation/ })).toBeVisible();
});

test("une idée sur une thématique exclue est rejetée avec un motif visible", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/idees/nouvelle");
  await page.getByLabel("Intitulé").fill(`${PREFIXE} Coaching des managers de proximité`);
  await page.getByLabel("Niche : expertise pointue, public restreint").check();
  await page.locator("select[name=enjeu]").selectOption("Management et leadership de la transformation");
  await page.getByRole("button", { name: "Enregistrer l’idée" }).click();
  await page.waitForURL(/\/idees\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("alert").filter({ hasText: "Idée rejetée" })).toHaveText("Idée rejetée : Thématique hors périmètre : coaching / supervision d'équipes.");
  await expect(page.getByRole("button", { name: "Retenir" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Créer un brouillon de fiche" })).toHaveCount(0);

  await page.goto("/idees?statut=rejetee");
  await expect(page.getByText("Thématique hors périmètre : coaching / supervision d'équipes.")).toBeVisible();
});

test("export Excel avec ligne de moyennes ; génération IA indisponible sans clé", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/idees");
  const [telechargement] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exporter en Excel" }).click()]);
  expect(telechargement.suggestedFilename()).toMatch(/^ESME-Forge-idees-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const [{ data }] = await readXlsxFile(await readFile((await telechargement.path())!));
  const entete = data[0] as string[];
  const derniere = data.at(-1)!;
  expect(entete).toContain("Note /100");
  expect(String(derniere[0])).toMatch(/^Moyenne \(\d+ idée\(s\) notée\(s\)\)$/);
  const totaux = data.slice(1, -1).map((l) => l[entete.indexOf("Note /100")]).filter((v): v is number => typeof v === "number");
  const attendu = Math.round((totaux.reduce((s, v) => s + v, 0) / totaux.length) * 10) / 10;
  expect(derniere[entete.indexOf("Note /100")]).toBe(attendu);

  await page.goto("/idees/generer");
  await expect(page.getByText("La génération est indisponible")).toBeVisible();
  await expect(page.getByRole("button", { name: "Générer et noter les idées" })).toBeDisabled();
});

test("le lecteur consulte les idées sans pouvoir en créer", async ({ page }) => {
  await seConnecter(page, "lecteur");
  await page.goto("/idees");
  await expect(page.getByRole("link", { name: "Orchestrer des agents IA pour ingénieurs (démo)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Saisir une idée" })).toHaveCount(0);
  await page.getByRole("link", { name: "Orchestrer des agents IA pour ingénieurs (démo)" }).click();
  await expect(page.getByTestId("score-total")).toContainText("76");
  await expect(page.getByRole("button", { name: "Retenir" })).toHaveCount(0);
  await page.goto("/idees/nouvelle");
  await expect(page).toHaveURL(/\/\?refus=1$/);
});
