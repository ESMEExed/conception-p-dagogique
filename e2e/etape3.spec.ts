// Étape 3 : éditeur par section, propositions IA en différences, versions, commentaires, circuit de validation.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";

test.afterAll(supprimerProgrammesTest);

test("éditer une section crée une version, comparable et restaurable", async ({ page }) => {
  const { id } = await creerProgrammeTest("E2E Éditez une section");
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/editer`);

  const objectifs = page.getByTestId("section-objectifs");
  await objectifs.getByRole("button", { name: /Taper moi-même/ }).click();
  const zone = objectifs.getByLabel("Texte : Objectifs pédagogiques");
  await zone.fill("Expliquer le fonctionnement d’un modèle de langage.\nStructurer un prompt professionnel.\nVérifier les sorties et protéger les données.");
  await objectifs.getByText("Voir les changements").click();
  await expect(objectifs.getByTestId("differences").locator("ins").first()).toBeVisible();
  await objectifs.getByPlaceholder("Motif de la modification (facultatif)").fill("Verbes d’action plus observables");
  await objectifs.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByTestId("section-objectifs").getByTestId("texte-section")).toContainText("Expliquer le fonctionnement");
  await page.screenshot({ path: "docs/captures/etape3-editeur.png", fullPage: true });

  // L'en-tête aussi : la durée passe à 1 jour
  await page.getByTestId("en-tete").getByLabel("Durée").selectOption("1");
  await page.getByRole("button", { name: "Enregistrer l’en-tête" }).click();
  await expect(page.getByTestId("en-tete").getByRole("status")).toContainText("version 3");

  await page.goto(`/programmes/${id}/versions?comparer=1`);
  await expect(page.getByTestId("liste-versions")).toContainText("Verbes d’action plus observables");
  await expect(page.getByText("Version 3 · actuelle")).toBeVisible();
  await expect(page.locator("del").filter({ hasText: "Comprendre" }).first()).toBeVisible();
  await page.screenshot({ path: "docs/captures/etape3-versions.png", fullPage: true });

  await page.getByRole("button", { name: "Restaurer la version 1" }).click();
  await expect(page.getByRole("status")).toContainText("nouvelle version 4");
  const { data } = await service.from("programme_sections").select("contenu").eq("programme_id", id).eq("type", "objectifs").single();
  expect((data!.contenu as { valeur: string[] }).valeur[0]).toMatch(/^Comprendre le fonctionnement/);
  const { data: prog } = await service.from("programmes").select("duree_jours, version_courante").eq("id", id).single();
  expect(Number(prog!.duree_jours)).toBe(0.5);
  expect(prog!.version_courante).toBe(4);
});

test("une proposition IA s'affiche en différences et ne s'applique qu'après acceptation", async ({ page }) => {
  const { id, sections } = await creerProgrammeTest("E2E Proposition IA");
  // Proposition insérée directement (le test ne dépend pas de l'API) : on vérifie le circuit de décision.
  const apres = ["Comprendre le fonctionnement d’un modèle de langage et repérer les usages à forte valeur.", "Structurer un prompt professionnel.", "Vérifier, protéger, ménager."];
  const { data: avant } = await service.from("programme_sections").select("contenu").eq("id", sections.objectifs).single();
  const { data: prop } = await service
    .from("ia_propositions")
    .insert({ section_id: sections.objectifs, action: "raccourcir", avant: avant!.contenu, apres: { valeur: apres, explication: "Proposition de test." } })
    .select("id")
    .single();
  const { data: prop2 } = await service
    .from("ia_propositions")
    .insert({ section_id: sections.les_plus, action: "reformuler", avant: { valeur: [] }, apres: { valeur: ["Un argument proposé."], explication: "Proposition de test." } })
    .select("id")
    .single();

  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/editer`);
  const bloc = page.getByTestId("section-objectifs").getByTestId("proposition");
  await expect(bloc).toContainText("Proposition de l’IA");
  await expect(bloc.locator("ins").first()).toBeVisible();
  await expect(bloc.locator("del").first()).toBeVisible();
  await page.getByTestId("section-objectifs").screenshot({ path: "docs/captures/etape3-proposition-ia.png" });

  // Tant que rien n'est accepté, la section ne change pas
  let { data: s } = await service.from("programme_sections").select("contenu").eq("id", sections.objectifs).single();
  expect((s!.contenu as { valeur: string[] }).valeur).toEqual((avant!.contenu as { valeur: string[] }).valeur);

  await bloc.getByRole("button", { name: "Accepter", exact: true }).click();
  await expect(page.getByTestId("section-objectifs").getByTestId("texte-section")).toContainText("Vérifier, protéger, ménager.");
  ({ data: s } = await service.from("programme_sections").select("contenu").eq("id", sections.objectifs).single());
  expect((s!.contenu as { valeur: string[] }).valeur).toEqual(apres);

  await page.getByTestId("section-les_plus").getByTestId("proposition").getByRole("button", { name: "Refuser" }).click();
  await expect(page.getByTestId("section-les_plus").getByTestId("proposition")).toHaveCount(0);

  const { data: statuts } = await service.from("ia_propositions").select("id, statut").in("id", [prop!.id, prop2!.id]);
  expect(Object.fromEntries(statuts!.map((x) => [x.id, x.statut]))).toEqual({ [prop!.id]: "accepte", [prop2!.id]: "refuse" });
});

test("circuit : attribution au formateur, commentaires, puis verrouillage à la validation", async ({ page, browser }) => {
  const { id } = await creerProgrammeTest("E2E Circuit formateur");
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}`);
  await page.getByLabel("Formateur à attribuer").selectOption({ label: "Formateur démo" });
  await page.getByRole("button", { name: "Attribuer" }).click();
  await expect(page.getByTestId("formateurs")).toContainText("Formateur démo");
  await page.getByLabel("Statut").selectOption("revue_formateur");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByRole("status")).toContainText("Statut mis à jour");

  // Le formateur voit le programme, commente et édite
  const ctx = await browser.newContext();
  const pf = await ctx.newPage();
  await seConnecter(pf, "formateur");
  await pf.goto("/programmes");
  await pf.getByRole("link", { name: "E2E Circuit formateur" }).click();
  await pf.getByRole("link", { name: "Modifier rubrique par rubrique" }).click();
  const publicCible = pf.getByTestId("section-public_cible");
  await publicCible.getByText(/^Commentaires/).click();
  await publicCible.getByLabel("Commenter : Public cible").fill("Préciser : chefs de projet en site industriel ?");
  await publicCible.getByRole("button", { name: "Commenter" }).click();
  await expect(publicCible.getByText("Préciser : chefs de projet en site industriel ?")).toBeVisible();
  await publicCible.getByRole("button", { name: /Taper moi-même/ }).click();
  await publicCible.getByLabel("Texte : Public cible").fill("Chefs de projet et PMO de sites industriels");
  await publicCible.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pf.getByTestId("section-public_cible").getByTestId("texte-section")).toHaveText("Chefs de projet et PMO de sites industriels");

  // Le concepteur voit le commentaire, le résout et valide le programme
  await page.goto(`/programmes/${id}/editer`);
  const bloc = page.getByTestId("section-public_cible");
  await expect(bloc.getByText("Préciser : chefs de projet en site industriel ?")).toBeVisible();
  await expect(bloc.getByText("Formateur démo")).toBeVisible();
  await bloc.getByRole("button", { name: "Marquer résolu" }).click();
  await expect(bloc.getByText(/résolu/).first()).toBeVisible();
  await page.goto(`/programmes/${id}`);
  await page.getByLabel("Statut").selectOption("valide_pedagogie");
  await page.getByRole("button", { name: "Appliquer" }).click();
  await expect(page.getByRole("status")).toContainText("Statut mis à jour");

  // Le formateur est désormais en lecture seule
  await pf.goto(`/programmes/${id}/editer`);
  await expect(pf.getByText("Lecture seule")).toBeVisible();
  await expect(pf.getByTestId("section-public_cible").getByRole("button", { name: /Taper moi-même/ })).toHaveCount(0);
  await ctx.close();
});
