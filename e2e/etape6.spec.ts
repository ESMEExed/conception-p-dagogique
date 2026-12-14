// Étape 6 : veille sourcée — saisie avec rejet d'un fait sans URL, filtres, détail, lien vers
// l'idéation, cartographie, droits du lecteur, route planifiée protégée.
import { test, expect } from "@playwright/test";
import { seConnecter, service } from "./outils";

const PREFIXE = "E2E Veille";

async function nettoyer() {
  await service.from("veille_notes").delete().like("titre", `${PREFIXE}%`);
}
test.beforeAll(nettoyer);
test.afterAll(nettoyer);

test("saisie d'une note : un fait sans URL est refusé, la note sourcée est enregistrée", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/veille");
  await expect(page.getByRole("heading", { name: "Lancer une veille" })).toBeVisible();
  await expect(page.getByRole("link", { name: "NIS 2 : l’énergie parmi les secteurs hautement critiques (démo)" })).toBeVisible();

  await page.getByRole("link", { name: "Saisir une note" }).click();
  // La page de liste a aussi un filtre « flux » : attendre le formulaire de saisie
  await expect(page.getByRole("heading", { name: "Saisir une note de veille" })).toBeVisible();
  await page.locator("select[name=flux]").selectOption("reglementaire");
  await page.locator("select[name=thematique]").selectOption("ENRJ");
  await page.getByLabel("Titre", { exact: true }).fill(`${PREFIXE} Décret tertiaire : nouvelles échéances`);
  await page.getByLabel("Résumé").fill("Le dispositif éco-énergie tertiaire fixe des objectifs de réduction des consommations : besoin de compétences en pilotage énergétique.");
  await page.getByLabel("Fait n° 1", { exact: true }).fill("Le dispositif éco-énergie tertiaire vise une réduction de 40 % des consommations d’énergie en 2030 par rapport à 2010.");
  await page.getByLabel("URL du fait n° 1").fill("https://www.ecologie.gouv.fr/politiques-publiques/dispositif-eco-energie-tertiaire");
  await page.getByLabel("Titre de la source n° 1").fill("Dispositif éco-énergie tertiaire – ministère");
  await page.getByLabel("Fait n° 2", { exact: true }).fill("Les entreprises cherchent des responsables énergie.");
  await page.getByLabel("Transition énergétique").check();
  await page.getByLabel("Industrie", { exact: true }).check();
  await page.locator("textarea[name=tags_metiers]").fill("responsable énergie, directeur de site");

  await page.getByRole("button", { name: "Enregistrer la note" }).click();
  const alerte = page.getByRole("alert").filter({ hasText: "Note non enregistrée" });
  await expect(alerte).toContainText("Fait n° 2 : Fait sans URL : un fait non sourcé n’est pas conservé.");
  await expect(page).toHaveURL(/\/veille\/nouvelle$/);
  await expect(alerte.getByRole("listitem")).toHaveCount(1);
  await page.screenshot({ path: "docs/captures/etape6-fait-sans-url.png", fullPage: true });

  // Les valeurs saisies sont conservées : on retire le fait non sourcé et on renvoie
  await expect(page.getByLabel("Titre", { exact: true })).toHaveValue(`${PREFIXE} Décret tertiaire : nouvelles échéances`);
  await expect(page.getByLabel("URL du fait n° 1")).toHaveValue("https://www.ecologie.gouv.fr/politiques-publiques/dispositif-eco-energie-tertiaire");
  await expect(page.getByLabel("Transition énergétique")).toBeChecked();
  await page.locator("textarea[name=fait_1]").fill("");
  await page.getByRole("button", { name: "Enregistrer la note" }).click();

  await expect(page).toHaveURL(/\/veille\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: `${PREFIXE} Décret tertiaire : nouvelles échéances` })).toBeVisible();
  const faits = page.getByRole("list", { name: "Faits sourcés" });
  await expect(faits.getByRole("listitem")).toHaveCount(1);
  await expect(faits.getByRole("link")).toHaveAttribute("href", "https://www.ecologie.gouv.fr/politiques-publiques/dispositif-eco-energie-tertiaire");
  await expect(page.getByText("responsable énergie", { exact: true })).toBeVisible();

  // Vers l'idéation, note présélectionnée
  await page.getByRole("link", { name: "Générer des idées à partir de cette note" }).click();
  await expect(page).toHaveURL(/\/idees\/generer\?veille=/);
  await expect(page.getByRole("checkbox", { name: new RegExp(`${PREFIXE} Décret tertiaire`) })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /NIS 2/ })).not.toBeChecked();

  // Cartographie : signal de veille sous « Efficacité énergétique »
  await page.goto("/cartographie?voir=veille");
  await expect(page.getByRole("link", { name: `${PREFIXE} Décret tertiaire : nouvelles échéances` })).toBeVisible();
  await expect(page.getByRole("link", { name: "NIS 2 : l’énergie parmi les secteurs hautement critiques (démo)" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape6-cartographie.png", fullPage: true });
});

test("filtres, détail sourcé, note sans source et archivage", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/veille?flux=reglementaire");
  const liste = page.getByRole("list", { name: "Notes de veille" });
  await expect(liste.getByRole("link", { name: /NIS 2/ })).toBeVisible();
  await expect(liste.getByRole("link", { name: /CSRD/ })).toHaveCount(0);

  await page.goto("/veille?secteur=" + encodeURIComponent("Énergie et environnement"));
  await expect(liste.getByRole("link", { name: /CSRD/ })).toBeVisible();
  await expect(liste.getByRole("link", { name: /Règlement européen sur l’IA/ })).toHaveCount(0);

  await page.goto("/veille");
  await expect(liste.getByText("Aucune source trouvée")).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape6-veille.png", fullPage: true });

  await liste.getByRole("link", { name: /NIS 2/ }).click();
  await expect(page.getByRole("list", { name: "Faits sourcés" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Cyber-résilience des réseaux énergétiques (démo)" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape6-note.png", fullPage: true });

  await page.goto("/veille");
  await liste.getByRole("link", { name: /aucune source vérifiable/ }).click();
  await expect(page.getByText("Aucune source vérifiable n’a été trouvée : cette note ne rapporte aucun fait.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Générer des idées à partir de cette note" })).toHaveCount(0);
});

test("lecteur : lecture seule, sans lancement ni saisie", async ({ page }) => {
  await seConnecter(page, "lecteur");
  await page.goto("/veille");
  await expect(page.getByRole("link", { name: /NIS 2/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lancer une veille" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Saisir une note" })).toHaveCount(0);
  await page.goto("/veille/nouvelle");
  await expect(page).toHaveURL(/refus=1/);
});

test("la route planifiée refuse un appel sans le secret", async ({ request }) => {
  expect((await request.get("/api/cron/veille")).status()).toBe(401);
  expect((await request.get("/api/cron/veille", { headers: { Authorization: "Bearer mauvais-secret-de-test" } })).status()).toBe(401);
});
