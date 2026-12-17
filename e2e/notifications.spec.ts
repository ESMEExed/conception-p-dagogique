// Centre de notifications : la cloche compte les non lues, une notification arrivée pendant
// qu'on travaille s'affiche en bas de l'écran, un clic mène à ce qui est prêt et la marque lue.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";

let id = "";
let concepteur = "";
test.beforeAll(async () => {
  await supprimerProgrammesTest();
  id = (await creerProgrammeTest("E2E Notifications support")).id;
  const { data } = await service.from("profils").select("id").eq("email", "concepteur@esme-forge.test").single();
  concepteur = data!.id;
  await service.from("notifications").delete().eq("profil_id", concepteur);
});
test.afterAll(async () => {
  await supprimerProgrammesTest();
  await service.from("notifications").delete().eq("profil_id", concepteur);
});
test.use({ viewport: { width: 1440, height: 1000 } });

test("support prêt : la cloche prévient, un clic y mène, la notification devient lue", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto("/");
  const cloche = page.getByRole("button", { name: /^Notifications/ });
  await expect(cloche).toBeVisible();
  await expect(page.getByTestId("compteur-notifications")).toHaveCount(0);

  // La rédaction se termine pendant qu'on travaille ailleurs
  const { data: l } = await service.from("programme_livrables")
    .insert({ programme_id: id, type: "support", statut: "en_redaction", cree_par: concepteur }).select("id").single();
  await service.from("programme_livrables").update({ statut: "pret" }).eq("id", l!.id);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(page.getByTestId("compteur-notifications")).toHaveText("1");
  const toast = page.getByRole("status").filter({ hasText: "Support de cours prêt" });
  await expect(toast).toBeVisible();
  await expect(page).toHaveTitle(/^\(1\) /);

  await cloche.click();
  const panneau = page.getByRole("dialog", { name: "Centre de notifications" });
  await expect(panneau.getByText("E2E Notifications support")).toBeVisible();
  await page.screenshot({ path: "docs/captures/notifications-centre.png", animations: "disabled" });
  await panneau.getByRole("button", { name: /Support de cours prêt/ }).click();
  await expect(page).toHaveURL(new RegExp(`/programmes/${id}/support$`));
  await expect(page.getByTestId("compteur-notifications")).toHaveCount(0);
  const { data: n } = await service.from("notifications").select("lue_le").eq("profil_id", concepteur).single();
  expect(n!.lue_le).not.toBeNull();
});

test("la page Notifications garde l'historique, filtre les non lues et ouvre le lien", async ({ page }) => {
  const { data: l } = await service.from("programme_livrables")
    .insert({ programme_id: id, type: "exercices", statut: "en_redaction", cree_par: concepteur }).select("id").single();
  await service.from("programme_livrables").update({ statut: "echec", erreur: "Délai dépassé" }).eq("id", l!.id);

  await seConnecter(page, "concepteur");
  await page.goto("/notifications?filtre=non-lues");
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
  await expect(page.getByText("Exercices : la rédaction a échoué")).toBeVisible();
  await expect(page.getByText("Support de cours prêt")).toHaveCount(0);
  await page.getByRole("link", { name: "Toutes" }).click();
  await expect(page.getByText("Support de cours prêt")).toBeVisible();
  await page.screenshot({ path: "docs/captures/notifications-page.png", fullPage: true, animations: "disabled" });
  await page.getByRole("link", { name: /Exercices : la rédaction a échoué/ }).click();
  await expect(page).toHaveURL(new RegExp(`/programmes/${id}/exercices$`));
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Effacer les notifications lues" }).click();
  await expect(page.getByText("Aucune notification pour l’instant.")).toBeVisible();
});
