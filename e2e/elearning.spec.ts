// Module e-learning : masqué par défaut, création depuis une formation qui a un vrai déroulé,
// cadrage, tableau de transposition (corrigé à la main, puis validé), storyboard (couverture,
// contrôles, écran corrigé, point vérifié, validation).
// Les réponses de l'IA sont simulées (pas de clé API en local) : on les écrit en base.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";
import { FICHE_IA_300 } from "../src/lib/fiche/exemples";
import { derouleDeDepart } from "../src/lib/pipeline/deroule-depart";
import { fusionnerTransposition, sequencesDuDeroule, type LigneTranspositionIA } from "../src/lib/elearning/regles";
import { lignesEcrans } from "../src/lib/elearning/storyboard";
import { storyboardSimule } from "../tests/fixtures/storyboard";

let id = "";
let elearningId = "";
const reglage = (visibilite: string) =>
  service.from("reglages").update({ valeur: { visibilite, mots_par_minute: 200, seuil_reussite: 80, essais: 2 } }).eq("cle", "elearning");

test.beforeAll(async () => {
  await supprimerProgrammesTest();
  id = (await creerProgrammeTest("E2E E-learning Exploitez l’IA générative")).id;
});
test.afterAll(async () => {
  await supprimerProgrammesTest();
  await reglage("masque");
});
test.use({ viewport: { width: 1440, height: 1000 } });
test.describe.configure({ mode: "serial" });

test("masqué par défaut : ni menu, ni bouton, ni page", async ({ page }) => {
  await reglage("masque");
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}`);
  await expect(page.getByRole("heading", { name: "Circuit de validation" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "E-learning" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "E-learning", exact: true })).toHaveCount(0);
  await page.goto("/elearning");
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
});

test("création, cadrage, transposition corrigée puis validée", async ({ page }) => {
  await reglage("tous");
  await seConnecter(page, "concepteur");

  // Sans vrai déroulé : on propose d'abord la conception guidée
  await page.goto(`/programmes/${id}`);
  await expect(page.getByText("Pas encore de vrai déroulé.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer l’e-learning" })).toHaveCount(0);

  // Avec un déroulé modifié par l'équipe
  const deroule = derouleDeDepart({ ...FICHE_IA_300, titre: "E2E E-learning Exploitez l’IA générative" }, "IA");
  await service.from("programme_deroules").insert({ programme_id: id, deroule });
  await page.reload();
  await page.getByRole("button", { name: "Créer l’e-learning" }).click();
  await expect(page).toHaveURL(/\/elearning\/[0-9a-f-]{36}$/);
  elearningId = page.url().split("/").pop()!;

  // Cadrage : objectifs repris mot pour mot
  await expect(page.getByRole("heading", { name: "Ce que l’e-learning reprend de la formation" })).toBeVisible();
  for (const o of FICHE_IA_300.objectifs) await expect(page.getByText(o, { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: /Mixte \(blended\)/ }).check();
  await page.getByLabel("Durée visée de l’e-learning (minutes)").fill("90");
  await page.getByLabel("Contexte métier").fill("Bureau d’études d’une ETI industrielle, réponses à appels d’offres");
  await page.getByRole("button", { name: "Enregistrer" }).first().click();
  await expect(page.getByText("Cadrage enregistré.")).toBeVisible();
  await page.getByRole("heading", { name: "Cadrage", exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-cadrage.png", animations: "disabled" });

  // Transposition (simulée) : une ligne par séquence, un objectif en alerte
  const seq = sequencesDuDeroule(deroule);
  const ia: LigneTranspositionIA[] = seq.map((s, i) => ({
    ordre: s.ordre, bloom: i % 2 ? "appliquer" : "analyser",
    decision: i === 2 ? "synchrone" : "elearning",
    type_activite: i === 2 ? "classe_virtuelle" : i % 2 ? "cas_decisions" : "scenario_embranchements",
    activite: `Activité proposée pour S${s.ordre}`, justification: "Justification en une phrase.", duree_elearning_min: 12, alerte: "",
  }));
  const lignes = fusionnerTransposition(seq, ia);
  await service.from("elearning_transpositions").insert(lignes.map((l) => ({ ...l, elearning_id: elearningId })));
  await service.from("elearnings").update({
    etape: "transposition",
    bilan: { synthese: "L’essentiel passe en e-learning ; la mise en situation collective reste en classe virtuelle.", objectifs: [{ numero: 2, atteignable_distance: false, commentaire: "Demande un retour d’expert en direct.", temps_synchrone: "Classe virtuelle de 45 min" }] },
  }).eq("id", elearningId);

  await page.getByRole("link", { name: /Transposition/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/elearning/${elearningId}/transposition$`));
  await expect(page.getByRole("heading", { name: "Objectifs que l’e-learning seul ne permet pas d’atteindre" })).toBeVisible();
  await expect(page.getByText(`Objectif 2 : ${FICHE_IA_300.objectifs[1]}`)).toBeVisible();
  await expect(page.getByRole("rowheader", { name: /Total \(\d+ séquences, pauses non comptées\)/ })).toBeVisible();

  // Corriger S2 à la main
  await page.getByText("Modifier S2").click();
  const edition = page.locator("details[open]");
  await edition.getByLabel("Décision").selectOption("synchrone");
  await edition.getByLabel("Activité proposée").fill("Atelier en classe virtuelle : chacun analyse son propre DCE avec le formateur");
  await edition.getByRole("button", { name: "Enregistrer" }).click();
  await expect(edition.getByText("Ligne enregistrée.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "S2 ·" }).getByText("Corrigée à la main")).toBeVisible();
  await expect(edition.getByLabel("Décision")).toHaveValue("synchrone");
  await page.getByText("Modifier S2").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-transposition.png", animations: "disabled" });

  // Valider
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Valider la transposition" }).click();
  await expect(page.getByText(/Transposition validée par/)).toBeVisible();
  await expect(page.getByText("Modifier S2")).toHaveCount(0);
  const { data } = await service.from("elearnings").select("etape, validations").eq("id", elearningId).single();
  expect(data!.etape).toBe("storyboard");
  expect(data!.validations.transposition.nom).toBeTruthy();

  // Le déroulé et les objectifs d'origine n'ont pas bougé
  const { data: d } = await service.from("programme_deroules").select("deroule").eq("programme_id", id).single();
  expect(d!.deroule).toEqual(deroule);

  // Liste des modules
  await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name: "E-learning" }).click();
  await expect(page.getByRole("link", { name: /E2E E-learning Exploitez/ })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "E2E E-learning" }).getByText("Storyboard")).toBeVisible();
});

test("storyboard : scénario, écrans, couverture, correction, point vérifié, validation", async ({ page }) => {
  await reglage("tous");
  await seConnecter(page, "concepteur");
  await page.goto(`/elearning/${elearningId}/storyboard`);
  await expect(page.getByText(/Le storyboard n’a pas encore été rédigé/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Rédiger le storyboard" })).toBeVisible();

  // Rédaction simulée : ce que la boucle en arrière-plan écrit (voir tests/elearning-db.test.ts)
  const { data: lignes } = await service.from("elearning_transpositions").select("ordre, decision").eq("elearning_id", elearningId);
  const { data: e } = await service.from("elearnings").select("objectifs").eq("id", elearningId).single();
  const seq = lignes!.filter((l) => l.decision === "elearning").map((l) => l.ordre).sort((a, b) => a - b);
  const sb = storyboardSimule(seq, e!.objectifs.length);
  await service.from("elearnings").update({ storyboard: { ...sb.scenario, lancement: "simule", ecrits: 2, modele: "simule" } }).eq("id", elearningId);
  await service.from("elearning_ecrans").insert(sb.ecrans.flatMap((liste, i) => lignesEcrans(i + 1, liste).map((l) => ({ ...l, elearning_id: elearningId }))));

  await page.reload();
  await expect(page.getByRole("heading", { name: "Fil rouge : Le marché de la métropole (cas fictif)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Module 1 · Décider d’y aller ou pas" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Durée calculée" })).toBeVisible();
  const couverture = page.getByRole("table", { name: "Couverture des objectifs" });
  await expect(couverture.getByRole("row")).toHaveCount(e!.objectifs.length + 1);
  await expect(couverture.getByText("Pas atteignable seul à distance : Classe virtuelle de 45 min")).toBeVisible();
  await expect(page.getByText(/point\(s\) bloquant/)).toHaveCount(0);
  await expect(page.getByText("1 point(s) « à vérifier » encore ouverts (à lever avant l’export).")).toBeVisible();
  await page.getByRole("heading", { name: "Contrôles" }).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: "docs/captures/elearning-storyboard-couverture.png", animations: "disabled" });

  // Corriger M1-E2 à la main
  const ecran = page.locator("#M1-E2");
  await ecran.getByText("Modifier M1-E2").click();
  await ecran.getByLabel("Titre").fill("Votre premier avis, en dix minutes");
  await ecran.getByLabel("Évaluation").selectOption("positionnement");
  await ecran.getByRole("button", { name: "Enregistrer" }).click();
  await expect(ecran.getByText("Écran enregistré.")).toBeVisible();
  await expect(ecran.getByRole("heading", { name: "Votre premier avis, en dix minutes" })).toBeVisible();
  await expect(ecran.getByText("Corrigé à la main")).toBeVisible();
  await expect(ecran.getByLabel("Évaluation")).toHaveValue("positionnement");

  // Lever le point à vérifier
  const premier = page.locator("#M1-E1");
  await premier.getByRole("button", { name: "Marquer comme vérifié" }).click();
  await expect(premier.getByText(/vérifié par .+ le /)).toBeVisible();
  await expect(page.getByText("1 point(s) « à vérifier » encore ouverts (à lever avant l’export).")).toHaveCount(0);

  await page.getByRole("heading", { name: "Module 1 · Décider d’y aller ou pas" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-storyboard.png", animations: "disabled" });

  // Valider : l'étape suivante est la production
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Valider le storyboard" }).click();
  await expect(page.getByText(/Storyboard validé par/)).toBeVisible();
  await expect(page.getByText("Modifier M1-E2")).toHaveCount(0);
  const { data } = await service.from("elearnings").select("etape, validations").eq("id", elearningId).single();
  expect(data!.etape).toBe("production");
  expect(data!.validations.storyboard.nom).toBeTruthy();
  const { data: e2 } = await service.from("elearning_ecrans").select("modifie_main, contenu").eq("elearning_id", elearningId).eq("module", 1).eq("ordre", 2).single();
  expect(e2).toMatchObject({ modifie_main: true, contenu: { titre: "Votre premier avis, en dix minutes", evaluation: "positionnement" } });
});
