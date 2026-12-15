// Connexion par mot de passe, sans e-mail : l'admin crée le compte, la personne remplace le mot de
// passe provisoire à sa première connexion ; l'admin peut en générer un nouveau (mot de passe oublié).
import { test, expect, type Page } from "@playwright/test";
import { seConnecter, service } from "./outils";

const EMAIL = "test-mdp@esme-forge.test";

async function supprimerCompte() {
  const { data } = await service.auth.admin.listUsers({ perPage: 1000 });
  const u = data?.users.find((x) => x.email === EMAIL);
  if (u) await service.auth.admin.deleteUser(u.id);
}
test.beforeAll(supprimerCompte);
test.afterAll(supprimerCompte);

async function connexionMdp(page: Page, mdp: string) {
  await page.context().clearCookies();
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(EMAIL);
  await page.getByLabel("Mot de passe").fill(mdp);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

async function choisirMdp(page: Page, mdp: string, confirmation = mdp) {
  await page.getByLabel("Nouveau mot de passe").fill(mdp);
  await page.getByLabel("Confirmer le mot de passe").fill(confirmation);
  await page.getByRole("button", { name: "Enregistrer mon mot de passe" }).click();
}

test("compte créé par l'admin, mot de passe provisoire remplacé, puis réinitialisé", async ({ page }) => {
  // 1. L'admin crée le compte : le mot de passe provisoire s'affiche une fois
  await seConnecter(page, "admin");
  await page.goto("/utilisateurs");
  const creation = page.locator("form").filter({ has: page.getByRole("button", { name: "Créer le compte" }) });
  await creation.getByLabel("E-mail").fill(EMAIL);
  await creation.getByLabel("Nom").fill("Test Mot de passe");
  await creation.getByLabel("Rôle").selectOption("concepteur");
  await creation.getByRole("button", { name: "Créer le compte" }).click();
  const provisoire = (await page.getByTestId("mdp-provisoire").textContent())!.trim();
  expect(provisoire).toMatch(/^[\w]{4}(-[\w]{4}){3}$/);
  await page.screenshot({ path: "docs/captures/connexion-creation-compte.png" });

  // 2. Mauvais mot de passe : message neutre
  await connexionMdp(page, "pas-le-bon-mot-de-passe");
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText("Adresse ou mot de passe incorrect.");
  await expect(page).toHaveURL(/\/connexion/);
  await page.screenshot({ path: "docs/captures/connexion-mot-de-passe.png" });

  // 3. Première connexion : changement obligatoire, l'application est inaccessible avant
  await connexionMdp(page, provisoire);
  await expect(page).toHaveURL(/\/mot-de-passe$/);
  await expect(page.getByRole("heading", { name: "Choisissez votre mot de passe" })).toBeVisible();
  await page.goto("/programmes");
  await expect(page).toHaveURL(/\/mot-de-passe$/);
  await choisirMdp(page, "une phrase de passe", "une phrase de pass");
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toContainText("pas identiques");
  await page.screenshot({ path: "docs/captures/connexion-premier-mot-de-passe.png" });
  const nouveau = "la forge pédagogique 2027";
  await choisirMdp(page, nouveau);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
  await page.goto("/programmes");
  await expect(page).toHaveURL(/\/programmes$/);

  // 4. Le mot de passe provisoire ne fonctionne plus ; le nouveau, si, sans repasser par le changement
  await connexionMdp(page, provisoire);
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText("Adresse ou mot de passe incorrect.");
  await connexionMdp(page, nouveau);
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();

  // 5. Mot de passe oublié : l'admin en génère un nouveau ; l'ancien cesse de fonctionner
  await page.context().clearCookies();
  await seConnecter(page, "admin");
  await page.goto("/utilisateurs");
  await page.getByRole("button", { name: "Nouveau mot de passe pour Test Mot de passe" }).click();
  const second = (await page.getByTestId("mdp-provisoire").textContent())!.trim();
  expect(second).not.toBe(provisoire);
  await connexionMdp(page, nouveau);
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveText("Adresse ou mot de passe incorrect.");
  await connexionMdp(page, second);
  await expect(page).toHaveURL(/\/mot-de-passe$/);

  // 6. Journal : création, changement et réinitialisation tracés
  const { data: u } = await service.from("profils").select("id, role").eq("email", EMAIL).single();
  expect(u!.role).toBe("concepteur");
  const { data: lignes } = await service.from("audit_log").select("action").eq("objet_id", u!.id);
  const actions = lignes!.map((l) => l.action);
  for (const a of ["creation_compte", "changement_mot_de_passe", "reinitialisation_mot_de_passe"]) expect(actions).toContain(a);
});

test("la page de connexion propose le mot de passe, et le lien e-mail en local", async ({ page }) => {
  // En ligne, le lien n'apparaît qu'avec CONNEXION_PAR_LIEN=1 (test unitaire de connexionParLienActive)
  await page.goto("/connexion");
  await expect(page.getByLabel("Mot de passe")).toBeVisible();
  await expect(page.getByRole("link", { name: "Recevoir plutôt un lien par e-mail" })).toBeVisible();
});
