// Module e-learning : masqué par défaut, création depuis une formation qui a un vrai déroulé,
// cadrage, tableau de transposition (corrigé à la main, puis validé), storyboard (couverture,
// contrôles, écran corrigé, point vérifié, validation), production des activités jouées dans le
// vrai lecteur au clavier, sur ordinateur et mobile.
// Les réponses de l'IA sont simulées (pas de clé API en local) : on les écrit en base.
import { test, expect } from "@playwright/test";
import { creerProgrammeTest, seConnecter, service, supprimerProgrammesTest } from "./outils";
import { FICHE_IA_300 } from "../src/lib/fiche/exemples";
import { derouleDeDepart } from "../src/lib/pipeline/deroule-depart";
import { fusionnerTransposition, sequencesDuDeroule, type LigneTranspositionIA } from "../src/lib/elearning/regles";
import { lignesEcrans } from "../src/lib/elearning/storyboard";
import { lignesSimples } from "../src/lib/elearning/simple";
import { empreinteDeroule } from "../src/lib/elearning/regles";
import { storyboardSimule } from "../tests/fixtures/storyboard";
import { activitesSimulees } from "../tests/fixtures/activites";
import { unzipSync, strFromU8 } from "fflate";
import AxeBuilder from "@axe-core/playwright";
import { ACTIVITES } from "../tests/fixtures/activites";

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
  await expect(page.getByRole("navigation", { name: "Rubriques de la formation" }).getByRole("link", { name: "E-learning" })).toHaveCount(0);
  await page.goto(`/programmes/${id}/elearning`);
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  await page.goto("/elearning");
  await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
});

test("création, cadrage, transposition corrigée puis validée", async ({ page }) => {
  await reglage("tous");
  await seConnecter(page, "concepteur");

  // Sans vrai déroulé : on propose d'abord la conception guidée
  await page.goto(`/programmes/${id}`);
  // Mode simple : à partir du déroulé de départ, le bouton reste bloqué avec un conseil
  await expect(page.getByRole("radio", { name: /À partir du déroulé/ })).toBeChecked();
  await expect(page.getByText("Le déroulé actuel est le déroulé de départ, trop général pour en tirer un cours.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer le module" })).toBeDisabled();
  await page.getByRole("radio", { name: /À partir du support de cours/ }).check();
  await expect(page.getByText("Aucun support lisible n’est déposé.")).toBeVisible();
  // Mode avancé, replié : il exige un vrai déroulé
  await page.getByText("Mode avancé (cadrage, transposition, storyboard)").click();
  await expect(page.getByText("Pas encore de vrai déroulé.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer l’e-learning" })).toHaveCount(0);

  // Avec un déroulé modifié par l'équipe
  const deroule = derouleDeDepart({ ...FICHE_IA_300, titre: "E2E E-learning Exploitez l’IA générative" }, "IA");
  await service.from("programme_deroules").insert({ programme_id: id, deroule });
  // Rubrique « E-learning » juste après « Exercices »
  await page.reload();
  const rubriques = page.getByRole("navigation", { name: "Rubriques de la formation" }).getByRole("link");
  await expect(rubriques).toHaveText(["Fiche programme", "Déroulé pédagogique", "Support de cours", "Exercices", "E-learning"]);
  await rubriques.filter({ hasText: "E-learning" }).click();
  await expect(page).toHaveURL(new RegExp(`/programmes/${id}/elearning$`));
  await expect(page.getByRole("heading", { name: "E-learning", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "E-learning" }).and(page.locator("[aria-current=page]"))).toBeVisible();
  await page.screenshot({ path: "docs/captures/formation-rubrique-elearning.png", animations: "disabled" });
  await expect(page.getByRole("button", { name: "Créer le module" })).toBeEnabled();
  await page.getByText("Mode avancé (cadrage, transposition, storyboard)").click();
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
  // D'abord une rédaction interrompue après le module 1 (relais refusé) : elle se reprend sans tout refaire
  await service.from("elearnings").update({
    storyboard: { ...sb.scenario, lancement: "simule", ecrits: 1, modele: "simule" },
    generation: { tache: "storyboard", libelle: "Rédaction du storyboard", statut: "echec", debut: "simule", fin: new Date().toISOString(), message: "Rédaction interrompue entre deux étapes (réponse 401) : cliquez sur « Reprendre la rédaction » : les modules déjà écrits sont gardés." },
  }).eq("id", elearningId);
  await service.from("elearning_ecrans").insert(lignesEcrans(1, sb.ecrans[0]).map((l) => ({ ...l, elearning_id: elearningId })));
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: "Rédaction incomplète : 1 module(s) sur 2 ont leurs écrans." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reprendre la rédaction (modules 2 à 2)" })).toBeVisible();
  await page.getByRole("alert").filter({ hasText: "Rédaction incomplète" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-storyboard-reprise.png", animations: "disabled" });

  await service.from("elearnings").update({ storyboard: { ...sb.scenario, lancement: "simule", ecrits: 2, modele: "simule" }, generation: null }).eq("id", elearningId);
  await service.from("elearning_ecrans").insert(lignesEcrans(2, sb.ecrans[1]).map((l) => ({ ...l, elearning_id: elearningId })));

  await page.reload();
  await expect(page.getByRole("heading", { name: "Fil conducteur : Le marché de la métropole (cas fictif)" })).toBeVisible();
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

test("production : activités jouables dans le vrai lecteur, au clavier, sur ordinateur et mobile", async ({ page }) => {
  await reglage("tous");
  await seConnecter(page, "concepteur");
  await page.goto(`/elearning/${elearningId}/production`);
  await expect(page.getByRole("heading", { name: "Activités jouables" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Produire les activités" })).toBeVisible();

  // Production simulée : ce que la boucle en arrière-plan écrit (voir tests/elearning-db.test.ts)
  const { data: ecr } = await service.from("elearning_ecrans").select("id, module, ordre").eq("elearning_id", elearningId);
  for (const m of [1, 2]) {
    const liste = ecr!.filter((x) => x.module === m);
    for (const a of activitesSimulees(m, liste.map((x) => x.ordre))) {
      await service.from("elearning_ecrans").update({ activite: a.activite }).eq("id", liste.find((x) => x.ordre === a.ordre)!.id);
    }
  }
  const ecran = (m: number, o: number) => ecr!.find((x) => x.module === m && x.ordre === o)!.id;
  const derniers = (m: number) => Math.max(...ecr!.filter((x) => x.module === m).map((x) => x.ordre));

  await page.reload();
  await expect(page.getByText(`${ecr!.length} écran(s) sur ${ecr!.length} produits.`)).toBeVisible();
  await expect(page.locator("#M1-E1").getByText("Scénario à embranchements")).toBeVisible();
  await expect(page.locator("#M1-E3")).toContainText("Recherche d’erreurs");
  await page.locator("#M1-E3").getByRole("link").click();
  await expect(page.getByRole("region", { name: "Écran M1-E3" }).getByText(/forme différente de celle prévue/)).toBeVisible();
  const apercu = page.frameLocator("iframe[title^='Aperçu du module']");
  await expect(apercu.locator("#pos")).toHaveText(/^Écran 3 sur/); // le lecteur s'ouvre sur l'écran choisi
  await page.screenshot({ path: "docs/captures/elearning-production.png", animations: "disabled" });
  await page.getByRole("button", { name: "Mobile" }).click();
  await expect(page.locator("iframe[title^='Aperçu du module']")).toHaveAttribute("style", /width: 390px/);

  // Le lecteur seul : aucune requête hors de l'application
  const externes: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/") && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) externes.push(r.url()); });
  const lecteur = `/api/elearning/${elearningId}/lecteur`;
  const entree = async (nom: string) => { const b = page.getByRole("button", { name: nom, exact: true }); await b.focus(); await page.keyboard.press("Enter"); };

  // Accueil : objectifs, assistance à compléter, mentions obligatoires
  await page.goto(lecteur);
  await page.evaluate(() => sessionStorage.clear()); // l'aperçu de l'éditeur a laissé une progression dans l'onglet
  await page.goto(lecteur);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("E2E E-learning");
  await expect(page.getByText("Contacts et délais d’assistance à compléter avant la mise en ligne.")).toBeVisible();
  await expect(page.getByText(/référente handicap, Aude Bosvieux/)).toBeVisible();
  await expect(page.getByRole("link", { name: "aude.bosvieux@esme.fr" })).toHaveAttribute("href", "mailto:aude.bosvieux@esme.fr");
  await expect(page.getByText(/11941432494\. Cet enregistrement ne vaut pas agrément de l/)).toBeVisible();
  await entree("Commencer");
  await expect(page.getByText("À la fin de ce module, vous saurez : Rendre un avis go / no-go argumenté en 30 minutes.")).toBeVisible();

  // 1. Scénario à embranchements (rejouable)
  await page.goto(`${lecteur}?ecran=${ecran(1, 1)}`);
  await entree("Je propose une réponse argumentée demain matin");
  await expect(page.getByText("Prendre le temps d’analyser évite une décision à l’aveugle.")).toBeVisible();
  await entree("Continuer");
  await entree("Je le signale avec une estimation du risque");
  await entree("Continuer");
  await expect(page.getByText("Décision éclairée")).toBeVisible();
  await expect(page.getByText(/Vos choix : Je propose .* → Je le signale/)).toBeVisible();
  await entree("Rejouer le scénario");
  await expect(page.getByText("Votre directeur passe la tête : « Alors, on y va ? »")).toBeVisible();

  // 2. Cas à décisions avec dossier (indice après une erreur)
  await page.goto(`${lecteur}?ecran=${ecran(1, 2)}`);
  await page.getByText("Courriel de l’acheteur").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Les questions sont reçues jusqu’à 10 jours avant la date limite.")).toBeVisible();
  await page.getByRole("radio", { name: "Je pose la question à l’acheteur maintenant" }).focus();
  await page.keyboard.press("Space");
  await entree("Valider");
  await expect(page.getByText("C’est juste.")).toBeVisible();
  await entree("Décision suivante");
  await page.getByRole("radio", { name: "Dans une baisse de prix" }).check();
  await entree("Valider");
  await expect(page.getByText("Regardez la pondération.")).toBeVisible();
  await page.getByRole("radio", { name: "Dans le mémoire technique" }).check();
  await entree("Valider");
  await entree("Terminer");
  await expect(page.getByText("Toutes les décisions sont prises.")).toBeVisible();
  await page.screenshot({ path: "docs/captures/elearning-lecteur.png", animations: "disabled" });

  // 3. Recherche d'erreurs
  await page.goto(`${lecteur}?ecran=${ecran(1, 3)}`);
  await entree("Nous livrerons sous 18 mois alors que le cahier des charges impose 12 mois.");
  await expect(page.getByRole("button", { name: /18 mois/ })).toHaveAttribute("aria-pressed", "true");
  await entree("Le prix est indiqué hors taxes et toutes taxes, sans précision du taux.");
  await entree("Vérifier");
  await expect(page.getByText("2 erreur(s) trouvée(s) sur 2.")).toBeVisible();
  await expect(page.getByText(/Trouvée : Le délai proposé contredit l’exigence/)).toBeVisible();

  // 4. Tri dans des catégories (listes déroulantes, accessibles au clavier)
  await page.goto(`${lecteur}?ecran=${ecran(1, 4)}`);
  await page.getByLabel("Attestation d’assurance").selectOption("Pièce administrative");
  await page.getByLabel("Mémoire technique").selectOption("Pièce technique");
  await page.getByLabel("Planning de réalisation").selectOption("Pièce technique");
  await entree("Vérifier");
  await expect(page.getByText("3 élément(s) bien placé(s) sur 3.")).toBeVisible();

  // 5. Production, grille d'auto-évaluation, exemple d'expert ; le travail reste sur le poste
  await page.goto(`${lecteur}?ecran=${ecran(1, derniers(1))}`);
  await page.getByLabel("Votre production").fill("Délai : tenable. Compétences : oui. Risque : 1 % par jour.");
  const telechargement = page.waitForEvent("download");
  await entree("Télécharger mon travail");
  expect((await telechargement).suggestedFilename()).toBe("ma-production.txt");
  await entree("J’ai terminé ma production");
  await expect(page.getByText("Auto-évaluation : cochez les critères atteints")).toBeVisible();
  await entree("Voir l’exemple d’expert");
  await expect(page.getByText(/12 mois tenables avec deux équipes/)).toBeVisible();

  // 6. QCM (choix unique puis multiple) et texte à trous
  await page.goto(`${lecteur}?ecran=${ecran(2, 1)}`);
  await page.getByRole("radio", { name: "Les critères de jugement des offres" }).check();
  await page.getByRole("button", { name: "Valider" }).first().click();
  await page.getByRole("checkbox", { name: "Une pièce administrative manquante" }).check();
  await page.getByRole("checkbox", { name: "Une remise hors délai" }).check();
  await page.getByRole("button", { name: "Valider" }).last().click();
  await expect(page.getByText("C’est juste.")).toHaveCount(2);
  await page.goto(`${lecteur}?ecran=${ecran(2, 2)}`);
  await page.getByLabel("Trou 1").fill("Delai");
  await page.getByLabel("Trou 2").fill("CRITERES");
  await entree("Valider");
  await expect(page.getByText("2 trou(s) juste(s) sur 2.")).toBeVisible();

  // 7. Remise en ordre au clavier (boutons ↑ ↓, positions annoncées) : évaluation finale
  await page.goto(`${lecteur}?ecran=${ecran(2, 4)}`);
  await page.getByRole("button", { name: "Descendre : Rédiger le mémoire technique" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator("#annonce")).toHaveText("Rédiger le mémoire technique : position 3 sur 3");
  await entree("Vérifier");
  await expect(page.getByText("3 élément(s) bien placé(s) sur 3.")).toBeVisible();

  // Sommaire (Échap ferme), bilan : score des évaluations finales faites
  await entree("Sommaire");
  await expect(page.getByRole("dialog", { name: "Sommaire" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sommaire" })).toBeFocused();
  await entree("Sommaire");
  await entree("Bilan");
  await expect(page.getByText("100 %")).toBeVisible();
  await expect(page.getByText("Seuil de réussite atteint (80 %).")).toBeVisible();
  await expect(page.getByRole("button", { name: "Télécharger mes productions" })).toBeVisible();
  await entree("Réduire les animations");
  await expect(page.getByRole("button", { name: "Réduire les animations" })).toHaveAttribute("aria-pressed", "true");

  // Mobile : rien ne déborde
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${lecteur}?ecran=${ecran(1, 2)}`);
  await expect(page.getByRole("heading", { name: "Le dossier" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "docs/captures/elearning-lecteur-mobile.png", animations: "disabled" });
  expect(externes).toEqual([]);
});

// Fausse plateforme SCORM 1.2 : API « API » dans la fenêtre parente, données gardées dans le
// navigateur (une clé par tentative), journal des appels ; le paquet est servi tel qu'exporté.
const PLATEFORME = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fausse plateforme</title></head><body>
<script>
var k = new URLSearchParams(location.search).get("k");
var cmi = JSON.parse(localStorage.getItem("cmi-" + k) || '{"cmi.core.lesson_status":"not attempted","cmi.core.entry":"ab-initio"}');
var journal = JSON.parse(localStorage.getItem("journal-" + k) || "[]");
function garder() { localStorage.setItem("cmi-" + k, JSON.stringify(cmi)); localStorage.setItem("journal-" + k, JSON.stringify(journal)); }
window.API = {
  LMSInitialize: function () { journal.push("LMSInitialize"); garder(); return "true"; },
  LMSGetValue: function (c) { return cmi[c] || (c === "cmi.interactions._count" ? "0" : ""); },
  LMSSetValue: function (c, v) {
    cmi[c] = String(v);
    var m = /^cmi\\.interactions\\.(\\d+)\\./.exec(c);
    if (m) cmi["cmi.interactions._count"] = String(Math.max(Number(cmi["cmi.interactions._count"] || 0), Number(m[1]) + 1));
    journal.push("set " + c + "=" + v); garder(); return "true";
  },
  LMSCommit: function () { journal.push("LMSCommit"); garder(); return "true"; },
  LMSFinish: function () { journal.push("LMSFinish"); cmi["cmi.core.entry"] = "resume"; garder(); return "true"; },
  LMSGetLastError: function () { return "0"; }, LMSGetErrorString: function () { return ""; }, LMSGetDiagnostic: function () { return ""; }
};
</script>
<iframe src="paquet/index.html" title="Module" width="1200" height="820"></iframe></body></html>`;
const TYPES: Record<string, string> = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", woff2: "font/woff2", xml: "application/xml", txt: "text/plain" };

test("export SCORM 1.2 : paquet joué dans une fausse plateforme (lancement, réussite, échec, abandon, reprise)", async ({ page }) => {
  test.setTimeout(180_000);
  await reglage("tous");
  await seConnecter(page, "concepteur");

  // Page « Contrôle et export » : export fermé tant que le contrôle n'est pas validé
  await page.goto(`/elearning/${elearningId}/controle`);
  await expect(page.getByRole("heading", { name: "Export SCORM", exact: true })).toBeVisible();
  await expect(page.getByText("Export fermé tant que le contrôle n’est pas validé.")).toBeVisible();
  await expect(page.getByText(/Assistance technique et pédagogique, et délai de réponse, à renseigner/)).toBeVisible();
  expect((await page.request.get(`/api/elearning/${elearningId}/scorm`)).status()).toBe(409);

  // Assistance saisie par l'équipe ; derniers points « à vérifier » levés ; puis validation
  await page.getByLabel("Assistance technique").fill("Support de la plateforme, par courriel");
  await page.getByLabel("Assistance pédagogique").fill("Équipe pédagogique ESME, par courriel");
  await page.getByLabel("Délai de réponse").fill("Sous 48 heures ouvrées");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Assistance enregistrée.")).toBeVisible();
  const { data: points } = await service.from("elearning_ecrans").select("id, a_verifier").eq("elearning_id", elearningId);
  for (const x of points!) {
    const av = (x.a_verifier as { texte: string; leve_le?: string }[]).map((p) => (p.leve_le ? p : { ...p, leve_par: "E2E", leve_le: new Date().toISOString() }));
    await service.from("elearning_ecrans").update({ a_verifier: av }).eq("id", x.id);
  }
  await page.reload();
  const bloquants = await page.getByText("Bloquant", { exact: true }).count();
  if (bloquants) console.log(await page.getByRole("heading", { name: "Rapport des contrôles" }).locator("..").innerText());
  expect(bloquants).toBe(0);
  await page.getByRole("button", { name: "Valider le contrôle" }).click();
  await expect(page.getByText("Contrôle validé : l’export est ouvert.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Tout le module (SCORM 1.2)" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Module 1 en SCORM 2004" })).toBeVisible();
  await page.screenshot({ path: "docs/captures/elearning-export.png", animations: "disabled" });

  // Le paquet d'une seule séquence (module 1), tel qu'il sera déposé sur la plateforme
  const r = await page.request.get(`/api/elearning/${elearningId}/scorm?module=1`);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-disposition"]).toMatch(/filename="[A-Za-z0-9._-]+-scorm12\.zip"/);
  const fichiers = unzipSync(new Uint8Array(await r.body()));
  expect(Object.keys(fichiers)).toContain("imsmanifest.xml");
  expect(strFromU8(fichiers["imsmanifest.xml"])).toContain("<adlcp:masteryscore>80</adlcp:masteryscore>");
  expect((await page.request.get(`/api/elearning/${elearningId}/scorm`)).status()).toBe(200);

  const externes: string[] = [];
  await page.goto("about:blank"); // on quitte l'application : seules les requêtes du paquet comptent
  page.on("request", (q) => { if (!q.url().startsWith("http://lms.test/") && !q.url().startsWith("data:") && !q.url().startsWith("blob:")) externes.push(q.url()); });
  await page.route("http://lms.test/**", (route) => {
    const chemin = new URL(route.request().url()).pathname.slice(1);
    if (chemin === "lms.html") return route.fulfill({ contentType: "text/html", body: PLATEFORME });
    const f = chemin.startsWith("paquet/") ? fichiers[chemin.slice(7)] : undefined;
    if (!f) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: TYPES[chemin.split(".").pop()!] ?? "application/octet-stream", body: Buffer.from(f) });
  });
  const cmi = (k: string) => page.evaluate((k) => JSON.parse(localStorage.getItem("cmi-" + k) || "{}"), k) as Promise<Record<string, string>>;
  const journal = (k: string) => page.evaluate((k) => JSON.parse(localStorage.getItem("journal-" + k) || "[]"), k) as Promise<string[]>;
  const sco = page.frameLocator("iframe[title='Module']");
  const pos = sco.locator("#pos");

  /** Parcourt tout le module ; sur chaque tri, place les éléments (justes ou non). */
  async function parcourir(juste: boolean) {
    await sco.getByRole("button", { name: "Commencer" }).click();
    for (let i = 0; i < 40 && (await pos.textContent()) !== "Bilan"; i++) {
      if (await sco.getByLabel("Attestation d’assurance").count()) {
        await sco.getByLabel("Attestation d’assurance").selectOption(juste ? "Pièce administrative" : "Pièce technique");
        await sco.getByLabel("Mémoire technique").selectOption(juste ? "Pièce technique" : "Pièce administrative");
        await sco.getByLabel("Planning de réalisation").selectOption(juste ? "Pièce technique" : "Pièce administrative");
        // Faux : on épuise les essais permis (la note ne compte qu'à la fin des essais)
        const verifier = sco.getByRole("button", { name: "Vérifier" });
        for (let e = 0; e < 5 && (await verifier.isEnabled()); e++) await verifier.click();
      }
      await sco.locator("#suiv").click();
    }
    await expect(pos).toHaveText("Bilan");
  }

  // 1. Lancement puis réussite : statut, score, interactions, temps de session, fin envoyée une fois
  await page.goto("http://lms.test/lms.html?k=reussite");
  await expect(sco.getByRole("heading", { level: 1 })).toContainText("Module 1");
  await expect(sco.getByText("Aucune plateforme de formation détectée")).toHaveCount(0);
  expect((await cmi("reussite"))["cmi.core.lesson_status"]).toBe("incomplete");
  await parcourir(true);
  await expect(sco.getByText("100 %")).toBeVisible();
  let c = await cmi("reussite");
  expect(c["cmi.core.lesson_status"]).toBe("passed");
  expect(c["cmi.core.score.raw"]).toBe("100");
  expect(c["cmi.core.score.max"]).toBe("100");
  expect(Number(c["cmi.interactions._count"])).toBeGreaterThan(0);
  expect(c["cmi.interactions.0.result"]).toBe("correct");
  expect(c["cmi.interactions.0.type"]).toBe("matching");
  expect(c["cmi.suspend_data"].length).toBeLessThanOrEqual(4096);
  expect(c["cmi.suspend_data"]).toMatch(/^1\.[0-9a-z]+\.[01a-u-]*$/);
  await page.goto("http://lms.test/lms.html?k=autre"); // quitter le module : fin de session
  c = await cmi("reussite");
  expect(c["cmi.core.session_time"]).toMatch(/^\d{2,4}:\d{2}:\d{2}$/);
  expect(c["cmi.core.exit"]).toBe("");
  expect((await journal("reussite")).filter((x) => x === "LMSFinish")).toHaveLength(1);

  // 2. Échec : sous le seuil, le module est « failed »
  await page.goto("http://lms.test/lms.html?k=echec");
  await parcourir(false);
  c = await cmi("echec");
  expect(c["cmi.core.lesson_status"]).toBe("failed");
  expect(Number(c["cmi.core.score.raw"])).toBeLessThan(80);
  expect(c["cmi.interactions.0.result"]).toMatch(/^(wrong|0\.\d+)$/);

  // 3. Abandon en cours de route, puis reprise au bon écran
  await page.goto("http://lms.test/lms.html?k=abandon");
  await sco.getByRole("button", { name: "Commencer" }).click();
  await sco.locator("#suiv").click();
  await sco.locator("#suiv").click();
  const ou = (await pos.textContent())!;
  const n = Number(/Écran (\d+) sur/.exec(ou)![1]);
  await page.reload();
  c = await cmi("abandon");
  expect(c["cmi.core.lesson_status"]).toBe("incomplete");
  expect(c["cmi.core.exit"]).toBe("suspend");
  expect(c["cmi.core.session_time"]).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  expect(c["cmi.core.lesson_location"]).not.toBe("");
  expect((await journal("abandon")).filter((x) => x === "LMSFinish")).toHaveLength(1);
  // Au relancement, le module rouvre directement l'écran quitté ; l'accueil propose « Reprendre »
  await expect(pos).toHaveText(new RegExp(`^Écran ${n} sur`));
  await sco.locator("#prec").click();
  await sco.locator("#prec").click();
  await sco.locator("#prec").click();
  await expect(pos).toHaveText("Accueil");
  await sco.getByRole("button", { name: "Reprendre" }).click();
  await expect(pos).toHaveText(new RegExp(`^Écran ${n + 1} sur`));

  // 4. Sans plateforme : mode aperçu annoncé clairement
  await page.goto("http://lms.test/paquet/index.html");
  await expect(page.getByRole("status").filter({ hasText: "Aucune plateforme de formation détectée : mode aperçu." })).toBeVisible();

  // Rien ne sort du paquet : aucune requête réseau hors de la plateforme
  expect(externes).toEqual([]);
});

test("éditeur : plan, activité modifiée, graphe, forme, IA avant / après, commentaires, versions, aperçu protégé", async ({ page, browser }) => {
  test.setTimeout(240_000);
  await reglage("tous");
  await seConnecter(page, "concepteur");
  page.on("dialog", (d) => d.accept());
  const { data: ecr } = await service.from("elearning_ecrans").select("id, module, ordre").eq("elearning_id", elearningId);
  const nb = ecr!.length;
  const m1e1 = ecr!.find((x) => x.module === 1 && x.ordre === 1)!.id;
  const ecranSel = page.getByRole("region", { name: /^Écran M/ });
  const plan = page.getByRole("navigation", { name: "Plan du module" });
  const apercu = page.frameLocator("iframe[title^='Aperçu du module']");

  // Trois colonnes : plan, vrai lecteur sur l'écran choisi, réglages et activité
  await page.goto(`/elearning/${elearningId}/production?ecran=${m1e1}`);
  await expect(plan.locator("a[aria-current=page]")).toContainText("M1-E1");
  await expect(page.locator("iframe[title^='Aperçu du module']")).toHaveAttribute("src", new RegExp(`ecran=${m1e1}`));
  await expect(apercu.getByText("Votre directeur passe la tête : « Alors, on y va ? »")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Graphe du scénario · M1-E1" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Graphe du scénario : 4 étapes, 4 choix/ })).toBeVisible();

  // Version enregistrée à la main avant les essais
  await page.getByPlaceholder("Ex. : relu par l’expert métier").fill("Avant les essais e2e");
  await page.getByRole("button", { name: "Enregistrer une version" }).click();
  await expect(page.getByText(/^Version \d+ enregistrée\.$/)).toBeVisible();
  await page.waitForLoadState("networkidle"); // la page se rafraîchit après l'enregistrement de la version

  // Activité modifiée à la main : le lecteur affiche aussitôt le nouveau texte
  await ecranSel.getByLabel("Situation 1 · Situation", { exact: true }).fill("Le directeur vous demande votre avis avant midi.");
  await ecranSel.getByRole("button", { name: "Enregistrer l’activité" }).click();
  await expect(ecranSel.getByText("Activité enregistrée.")).toBeVisible();
  await expect(ecranSel.getByText("Corrigée à la main")).toBeVisible();
  await expect(apercu.getByText("Le directeur vous demande votre avis avant midi.")).toBeVisible();

  // Une impasse créée à la main apparaît dans le graphe et dans les problèmes
  await ecranSel.getByLabel("Situation 2 · Choix 1 · Mène à").selectOption("n2");
  await ecranSel.getByLabel("Situation 2 · Choix 2 · Mène à").selectOption("n2");
  await ecranSel.getByRole("button", { name: "Enregistrer l’activité" }).click();
  await expect(page.getByText("n2 : impasse, aucune fin n’est atteignable depuis cette situation.")).toBeVisible();
  await expect(ecranSel.getByText("Impasses (aucune fin atteignable) : n2.")).toBeVisible();
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "docs/captures/elearning-editeur.png", animations: "disabled" });
  await page.getByRole("heading", { name: "Graphe du scénario · M1-E1" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-graphe.png", animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });

  // Changer de forme sans perdre le contenu
  await ecranSel.getByLabel("Forme de l’activité").selectOption("qcm");
  await ecranSel.getByRole("button", { name: "Changer de forme" }).click();
  await expect(ecranSel.getByText(/Forme changée : QCM\./)).toBeVisible();
  await expect(ecranSel.getByLabel("Question 1 · Énoncé")).toHaveValue("Le directeur vous demande votre avis avant midi.");
  await expect(ecranSel.getByLabel("Question 1 · Choix 1 · Texte")).toHaveValue("Je propose une réponse argumentée demain matin");
  await expect(page.getByRole("heading", { name: /Graphe du scénario/ })).toHaveCount(0);

  // Réécriture par l'IA : proposition avant / après (simulée), acceptée
  const { data: actuel } = await service.from("elearning_ecrans").select("activite").eq("id", m1e1).single();
  const apres = structuredClone(actuel!.activite);
  apres.questions[0].indice = "Pensez à ce que coûte une décision prise sans analyse.";
  await service.from("elearning_propositions").insert({ ecran_id: m1e1, action: "reecrire", consigne: "un indice plus utile", avant: actuel!.activite, apres });
  await page.reload();
  await expect(ecranSel.getByRole("table", { name: "Avant et après la réécriture" })).toContainText("Pensez à ce que coûte une décision prise sans analyse.");
  await expect(ecranSel.getByRole("rowheader", { name: "Question 1 · Indice" })).toBeVisible();
  await ecranSel.getByRole("button", { name: "Accepter" }).click();
  await expect(ecranSel.getByLabel("Question 1 · Indice")).toHaveValue("Pensez à ce que coûte une décision prise sans analyse.");

  await page.waitForLoadState("networkidle"); // la page se rafraîchit après l'acceptation
  // Commentaire sur l'écran, compté dans le plan, puis résolu
  await ecranSel.getByLabel("Votre commentaire sur M1-E1").fill("Le choix 2 manque de nuance.");
  await ecranSel.getByRole("button", { name: "Commenter" }).click();
  await expect(ecranSel.getByText("Le choix 2 manque de nuance.")).toBeVisible();
  await expect(plan.locator("a[aria-current=page]")).toContainText("1 commentaire(s)");
  await ecranSel.getByRole("button", { name: "Marquer comme résolu" }).click();
  await expect(ecranSel.getByText(/· résolu/)).toBeVisible();

  // Plan : dupliquer (la copie s'ouvre), monter, supprimer ; ajouter un écran
  await plan.getByRole("button", { name: "Dupliquer" }).click();
  await expect(plan.locator("a[aria-current=page]")).toContainText("M1-E2");
  await expect(plan.locator("a[aria-current=page]")).toContainText("(copie)");
  await plan.getByRole("button", { name: "Monter M1-E2" }).click();
  await expect(plan.locator("a[aria-current=page]")).toContainText("M1-E1");
  await plan.getByRole("button", { name: "Supprimer" }).click();
  await expect(plan.getByRole("link", { name: /\(copie\)/ })).toHaveCount(0);
  await plan.getByRole("button", { name: /\+ Ajouter un écran/ }).first().click();
  await expect(plan.locator("a[aria-current=page]")).toContainText("Nouvel écran");
  expect((await service.from("elearning_ecrans").select("id").eq("elearning_id", elearningId)).data).toHaveLength(nb + 1);

  // Retour à la version d'avant les essais : tout revient, l'état d'avant est gardé en version
  await page.getByRole("listitem").filter({ hasText: "Avant les essais e2e" }).getByRole("button", { name: "Revenir à cette version" }).click();
  await expect(page.getByText(/Retour à la version \d+ effectué/)).toBeVisible();
  await page.goto(`/elearning/${elearningId}/production?ecran=${m1e1}`);
  await expect(ecranSel.getByLabel("Forme de l’activité")).toHaveValue("branches");
  await expect(page.getByRole("heading", { name: "Graphe du scénario · M1-E1" })).toBeVisible();
  expect((await service.from("elearning_ecrans").select("id").eq("elearning_id", elearningId)).data).toHaveLength(nb);
  await expect(page.getByText(/Avant le retour à la version/)).toBeVisible();

  // Aperçu protégé : lien sans compte, lecture seule, sans identifiant interne ; puis révoqué
  await page.getByRole("button", { name: "Créer un lien d’aperçu" }).click();
  const lienApercu = await page.getByLabel("Lien d’aperçu à transmettre").inputValue();
  expect(lienApercu).toMatch(/\/apercu-elearning\/[A-Za-z0-9_-]{43}$/);
  const invite = await browser.newContext();
  const visiteur = await invite.newPage();
  const externes: string[] = [];
  visiteur.on("request", (r) => { if (!r.url().startsWith("http://localhost:3000/")) externes.push(r.url()); });
  const rep = await visiteur.goto(lienApercu);
  expect(rep!.status()).toBe(200);
  await expect(visiteur.getByRole("heading", { level: 1 })).toContainText("E2E E-learning");
  expect(await rep!.text()).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  await page.getByRole("button", { name: "Révoquer" }).first().click();
  await expect(page.getByText("Lien révoqué : il ne s’ouvre plus.")).toBeVisible();
  const refus = await visiteur.goto(lienApercu);
  expect(refus!.status()).toBe(404);
  await expect(visiteur.getByRole("heading", { name: "Lien d’aperçu invalide" })).toBeVisible();
  expect((await visiteur.goto("/apercu-elearning/pas-un-jeton"))!.status()).toBe(404);
  expect(externes).toEqual([]);
  await invite.close();

  // Lecteur : voit et commente, ne modifie rien
  await seConnecter(page, "lecteur");
  await page.goto(`/elearning/${elearningId}/production?ecran=${m1e1}`);
  await expect(ecranSel.getByRole("button", { name: "Commenter" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Enregistrer l’activité" })).toHaveCount(0);
  await expect(plan.getByRole("button", { name: "Dupliquer" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Aperçu protégé" })).toHaveCount(0);
});

test("nouvelles activités au clavier, média déposé, contrôle qualité et audit d'accessibilité (WCAG 2.1 AA)", async ({ page }) => {
  test.setTimeout(120_000);
  await reglage("tous");
  await seConnecter(page, "concepteur");
  const { data: ecr } = await service.from("elearning_ecrans").select("id, module, ordre").eq("elearning_id", elearningId).order("module").order("ordre");
  const m2 = ecr!.filter((x) => x.module === 2);
  // Écrans du module 2 passés aux nouvelles formes (comme les écrirait l'éditeur)
  const formes = [ACTIVITES.zones, ACTIVITES.curseur, ACTIVITES.demonstration, ACTIVITES.synthese, ACTIVITES.media];
  for (const [i, a] of formes.entries()) await service.from("elearning_ecrans").update({ activite: a, activite_modifiee: true }).eq("id", m2[i].id);
  const [zones, curseur, demo, synthese, media] = m2;
  const lecteur = `/api/elearning/${elearningId}/lecteur`;
  const entree = async (nom: string) => { const b = page.getByRole("button", { name: nom, exact: true }); await b.focus(); await page.keyboard.press("Enter"); };
  const audit = async () => {
    // Mesure sur l'état final (les apparitions en fondu faussent les couleurs pendant l'animation)
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(r.violations.flatMap((v) => v.nodes.map((n) => `${v.id} · ${n.target.join(" ")} · ${n.any.map((a) => a.message).join(" ")}`))).toEqual([]);
  };

  // Zones à explorer : boutons dépliables annoncés, questions une fois tout ouvert
  await page.goto(`${lecteur}?ecran=${zones.id}`);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${lecteur}?ecran=${zones.id}`);
  await expect(page.getByText("Zones ouvertes : 0 sur 3")).toBeVisible();
  for (const z of ["Objet du marché", "Critères de jugement", "Date limite"]) await entree(`${["Objet du marché", "Critères de jugement", "Date limite"].indexOf(z) + 1} ${z}`);
  await expect(page.getByRole("button", { name: "2 Critères de jugement" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Leur pondération dit où mettre l’effort.")).toBeVisible();
  await expect(page.getByText("Zones ouvertes : 3 sur 3")).toBeVisible();
  await page.getByRole("radio", { name: "Les critères de jugement" }).focus();
  await page.keyboard.press("Space");
  await entree("Valider");
  await expect(page.getByText("C’est juste.")).toBeVisible();
  await audit();

  // Curseur d'estimation : flèches du clavier ou saisie, feedback selon l'écart
  await page.goto(`${lecteur}?ecran=${curseur.id}`);
  const glissiere = page.getByRole("slider");
  await glissiere.focus();
  await page.keyboard.press("End");
  await expect(glissiere).toHaveAttribute("aria-valuetext", "100 %");
  await page.getByLabel(/Votre estimation, en saisie directe/).fill("65");
  await entree("Valider mon estimation");
  await expect(page.getByText(/Bonne estimation\. Vous avez estimé 65 % ; la valeur attendue est 60 %\./)).toBeVisible();
  await expect(page.getByText(/Source : Règlement de consultation du cas fictif/)).toBeVisible();
  await audit();

  // Démonstration puis « à vous » : l'aide s'efface au fil des étapes
  await page.goto(`${lecteur}?ecran=${demo.id}`);
  await expect(page.getByText("Ce que l’expert va faire : Préparer une décision go / no-go en quatre gestes.")).toBeVisible();
  await entree("Étape suivante");
  await entree("Étape suivante");
  await entree("À vous de le refaire");
  await expect(page.getByText("À vous · avec l’aide")).toBeVisible();
  await page.getByRole("radio", { name: "Lire le règlement de consultation" }).check();
  await entree("Valider");
  await entree("Étape suivante");
  await expect(page.getByText("À vous · aide en cas d’erreur")).toBeVisible();
  await page.getByRole("radio", { name: "Lister les exigences bloquantes" }).check();
  await entree("Valider");
  await entree("Étape suivante");
  await expect(page.getByText("À vous · sans aide")).toBeVisible();
  await page.getByRole("radio", { name: "Chiffrer le risque principal" }).check();
  await entree("Valider");
  await entree("Terminer");
  await expect(page.getByText("Vous avez refait toute la procédure.")).toBeVisible();
  await audit();

  // Question de recul, carte de synthèse, plan d'action téléchargeable (rien n'est transmis)
  await page.goto(`${lecteur}?ecran=${synthese.id}`);
  await page.getByLabel("Qu’est-ce qui vous a fait changer d’avis pendant ce module ?").fill("La pondération des critères.");
  await page.getByLabel("Action", { exact: true }).fill("Relire le prochain règlement avec la grille");
  await expect(page.getByRole("definition").filter({ hasText: "Ils orientent l’effort de rédaction." })).toBeVisible();
  const plan = page.waitForEvent("download");
  await entree("Télécharger mon plan d’action");
  expect((await plan).suggestedFilename()).toBe("mon-plan-d-action.txt");
  await page.reload();
  await expect(page.getByLabel("Action", { exact: true })).toHaveValue("Relire le prochain règlement avec la grille"); // gardé sur le poste
  await audit();

  // Média sans fichier : transcription ouverte, jamais un faux lecteur
  await page.goto(`${lecteur}?ecran=${media.id}`);
  await expect(page.locator("video, audio")).toHaveCount(0);
  await expect(page.getByText("Ce que montre la vidéo")).toBeVisible();
  await expect(page.locator("details.transcription").first()).toHaveAttribute("open", "");

  // Dépôt du média dans l'éditeur, puis lecture avec sous-titres
  await page.goto(`/elearning/${elearningId}/production?ecran=${media.id}`);
  await expect(page.getByRole("heading", { name: "Fichier du média" })).toBeVisible();
  await page.getByLabel("Choisir le fichier vidéo ou audio").setInputFiles({ name: "Témoignage acheteuse.mp4", mimeType: "video/mp4", buffer: Buffer.from("00000018667479706d703432", "hex") });
  await expect(page.getByText(/Média déposé\./)).toBeVisible();
  await expect(page.getByText(/^Déposé : /)).toContainText("m2-e5-temoignage-acheteuse.mp4");
  await page.goto(`${lecteur}?ecran=${media.id}`);
  const video = page.locator("video");
  await expect(video).toHaveCount(1);
  expect(await video.getAttribute("src")).toMatch(/\/storage\/v1\/object\/sign\/elearning-medias\//);
  await expect(page.locator("video track[kind='subtitles']")).toHaveCount(1);
  await expect(page.locator("details.transcription").first()).not.toHaveAttribute("open", "");
  await audit();

  // Contrôle qualité : média sans durée bloquant, lien vers l'écran ; puis rapport et audit de la page
  await page.goto(`/elearning/${elearningId}/controle`);
  await expect(page.getByText(/M2-E5 : média déposé sans durée/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Valider le contrôle" })).toHaveCount(0);
  await expect(page.getByText(/Export fermé tant que le contrôle n’est pas validé/)).toBeVisible();
  await page.getByRole("link", { name: "Ouvrir M2-E5" }).first().click();
  await expect(page).toHaveURL(new RegExp(`ecran=${media.id}`));
  await page.goto(`/elearning/${elearningId}/controle`);
  await page.getByText("Contrastes du lecteur (WCAG 2.1 AA)").click();
  await expect(page.getByRole("cell", { name: "Insuffisant", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "docs/captures/elearning-controle.png", animations: "disabled" });
  const r = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  // Le média retiré, la transcription reprend sa place ; le fichier quitte le stockage
  await page.goto(`/elearning/${elearningId}/production?ecran=${media.id}`);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retirer le fichier" }).click();
  await expect(page.getByText("Média retiré : l’apprenant lira la transcription.")).toBeVisible();
  const { data: reste } = await service.storage.from("elearning-medias").list(elearningId);
  expect((reste ?? []).filter((o) => o.name.endsWith(".mp4"))).toEqual([]);
});

// Fausse plateforme SCORM 2004 : API « API_1484_11 » dans la fenêtre parente, même principe.
const PLATEFORME_2004 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fausse plateforme 2004</title></head><body>
<script>
var k = new URLSearchParams(location.search).get("k");
var cmi = JSON.parse(localStorage.getItem("cmi-" + k) || '{"cmi.completion_status":"not attempted","cmi.entry":"ab-initio"}');
var journal = JSON.parse(localStorage.getItem("journal-" + k) || "[]");
function garder() { localStorage.setItem("cmi-" + k, JSON.stringify(cmi)); localStorage.setItem("journal-" + k, JSON.stringify(journal)); }
window.API_1484_11 = {
  Initialize: function () { journal.push("Initialize"); garder(); return "true"; },
  GetValue: function (c) { return cmi[c] || (c === "cmi.interactions._count" ? "0" : ""); },
  SetValue: function (c, v) { cmi[c] = String(v); journal.push("set " + c); garder(); return "true"; },
  Commit: function () { journal.push("Commit"); garder(); return "true"; },
  Terminate: function () { journal.push("Terminate"); cmi["cmi.entry"] = "resume"; garder(); return "true"; },
  GetLastError: function () { return "0"; }, GetErrorString: function () { return ""; }, GetDiagnostic: function () { return ""; }
};
</script>
<iframe src="paquet/index.html" title="Module" width="1200" height="820"></iframe></body></html>`;

test("cours d'abord : partie de cours avec schéma dessiné, paquet SCORM 2004 et documents d'accompagnement", async ({ page }) => {
  test.setTimeout(180_000);
  await reglage("tous");
  await seConnecter(page, "concepteur");
  const { data: ecr } = await service.from("elearning_ecrans").select("id, module, ordre").eq("elearning_id", elearningId).order("module").order("ordre");
  const m2 = ecr!.filter((x) => x.module === 2);
  // Le module 2 s'ouvre sur deux écrans de cours (schéma en étapes, puis comparaison)
  const comparaison = {
    ...ACTIVITES.cours,
    introduction: "Deux façons de répondre : seul ou en groupement. Le choix dépend de ce que demande le marché.",
    schemas: [{
      forme: "comparaison", titre: "Répondre seul ou en groupement",
      items: [
        { libelle: "Décision rapide", detail: "", groupe: "Seul" },
        { libelle: "Marge conservée", detail: "", groupe: "Seul" },
        { libelle: "Compétences réunies", detail: "", groupe: "En groupement" },
        { libelle: "Références cumulées", detail: "", groupe: "En groupement" },
      ],
      alternative: "Seul : décision rapide et marge conservée. En groupement : compétences réunies et références cumulées.",
    }],
  };
  await service.from("elearning_ecrans").update({ activite: ACTIVITES.cours, activite_modifiee: true }).eq("id", m2[0].id);
  await service.from("elearning_ecrans").update({ activite: comparaison, activite_modifiee: true }).eq("id", m2[1].id);

  // Le cours se lit avant toute question : texte, schéma dessiné (décrit pour les lecteurs d'écran), exemple, à retenir
  await page.goto(`/api/elearning/${elearningId}/lecteur?ecran=${m2[0].id}`);
  const figure = page.locator("figure.sc-etapes");
  await expect(figure).toBeVisible();
  await expect(figure.locator("figcaption")).toHaveText("Lire un dossier de consultation");
  await expect(figure.locator("li")).toHaveCount(4);
  await expect(figure.getByText("Description du schéma : Quatre étapes dans l’ordre", { exact: false })).toBeAttached();
  await expect(page.getByRole("heading", { name: "Les critères de jugement" })).toBeVisible();
  await expect(page.getByText(/Un acheteur public pondère prix 40 %/)).toBeVisible();
  await expect(page.getByText(/Lire le règlement et ses critères avant le cahier des charges/)).toBeVisible();
  await expect(page.getByText("Média à produire")).toHaveCount(0);
  await expect(page.locator("img")).toHaveCount(1); // le logo seulement : aucune photo
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== "running"));
  await page.screenshot({ path: "docs/captures/elearning-cours.png", animations: "disabled" });
  let axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.goto(`/api/elearning/${elearningId}/lecteur?ecran=${m2[1].id}`);
  await expect(page.locator("figure.sc-comparaison h4")).toHaveText(["Seul", "En groupement"]);
  await page.setViewportSize({ width: 390, height: 844 }); // sur mobile, le schéma reste lisible sans défilement horizontal
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Contrôle validé à nouveau (la modification des écrans l'a rouvert), puis documents et export 2004
  await page.goto(`/elearning/${elearningId}/controle`);
  await expect(page.getByText("Bloquant", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Valider le contrôle" }).click();
  await expect(page.getByText("Contrôle validé : l’export est ouvert.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Documents d’accompagnement" })).toBeVisible();
  axe = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("heading", { name: "Documents d’accompagnement" }).evaluate((t) => { t.scrollIntoView({ block: "center" }); });
  await page.screenshot({ path: "docs/captures/elearning-documents.png", animations: "disabled" });
  const attendus: Record<string, RegExp> = {
    storyboard: /Storyboard\.docx"/, "fiche-distance": /Fiche formation a distance\.docx"/, guide: /Guide de mise en ligne\.docx"/,
    ancrage: /\.docx"/, queoval: /\.xlsx"/,
  };
  for (const [doc, nom] of Object.entries(attendus)) {
    const r = await page.request.get(`/api/elearning/${elearningId}/documents/${doc}`);
    expect(r.status(), doc).toBe(200);
    expect(r.headers()["content-disposition"]).toMatch(nom);
    expect(strFromU8((await r.body()).subarray(0, 2))).toBe("PK"); // docx et xlsx sont des archives
  }
  expect((await page.request.get(`/api/elearning/${elearningId}/documents/inconnu`)).status()).toBe(404);

  // Paquet SCORM 2004 du module 2 joué dans une fausse plateforme : le cours s'affiche, rien ne sort
  const r = await page.request.get(`/api/elearning/${elearningId}/scorm?version=2004&module=2`);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-disposition"]).toMatch(/-scorm2004\.zip"/);
  const fichiers = unzipSync(new Uint8Array(await r.body()));
  expect(strFromU8(fichiers["imsmanifest.xml"])).toContain("2004 3rd Edition");
  const externes: string[] = [];
  await page.goto("about:blank"); // on quitte l'application : seules les requêtes du paquet comptent
  page.on("request", (q) => { if (!q.url().startsWith("http://lms.test/") && !q.url().startsWith("data:") && !q.url().startsWith("blob:")) externes.push(q.url()); });
  await page.route("http://lms.test/**", (route) => {
    const chemin = new URL(route.request().url()).pathname.slice(1);
    if (chemin === "lms.html") return route.fulfill({ contentType: "text/html", body: PLATEFORME_2004 });
    const f = chemin.startsWith("paquet/") ? fichiers[chemin.slice(7)] : undefined;
    if (!f) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ contentType: TYPES[chemin.split(".").pop()!] ?? "application/octet-stream", body: Buffer.from(f) });
  });
  const cmi = () => page.evaluate(() => JSON.parse(localStorage.getItem("cmi-v2004") || "{}")) as Promise<Record<string, string>>;
  const sco = page.frameLocator("iframe[title='Module']");
  await page.goto("http://lms.test/lms.html?k=v2004");
  await expect(sco.getByText("Aucune plateforme de formation détectée")).toHaveCount(0);
  expect((await cmi())["cmi.completion_status"]).toBe("incomplete");
  await sco.getByRole("button", { name: "Commencer" }).click();
  await expect(sco.getByText("Avant de commencer, de mémoire")).toBeVisible(); // ouverture du module : rappel actif, puis le cours
  await sco.locator("#suiv").click();
  await expect(sco.locator("figure.sc-etapes")).toBeVisible();
  await sco.locator("#suiv").click();
  await expect(sco.locator("figure.sc-comparaison")).toBeVisible();
  await page.goto("http://lms.test/lms.html?k=autre"); // abandon : fin de session, reprise prévue
  const c = await cmi();
  expect(c["cmi.exit"]).toBe("suspend");
  expect(c["cmi.session_time"]).toMatch(/^PT(\d+H)?(\d+M)?\d+S$/);
  expect(c["cmi.location"]).not.toBe("");
  expect(c["cmi.suspend_data"].length).toBeLessThanOrEqual(64000);
  expect(c["cmi.success_status"]).toBe("unknown");
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("journal-v2004") || "[]")).filter((x: string) => x === "Terminate")).toHaveLength(1);
  expect(externes).toEqual([]);
});

test("mode simple : choisir la source, un seul bouton, puis la page du module (création, relecture, export)", async ({ page }) => {
  await reglage("tous");
  await seConnecter(page, "concepteur");
  await page.goto(`/programmes/${id}/elearning`);
  await expect(page.getByRole("group", { name: "Créer le module à partir de…" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Créer le module" })).toBeEnabled();
  await page.getByRole("group", { name: "Créer le module à partir de…" }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/captures/elearning-creer-simple.png", animations: "disabled" });

  // Ce que la création en arrière-plan écrit (simulé : pas de clé API en local, voir tests/elearning-db.test.ts)
  const { data: d } = await service.from("programme_deroules").select("deroule").eq("programme_id", id).single();
  const { data: cree } = await service.from("elearnings").insert({
    programme_id: id, titre: "E2E E-learning Exploitez l’IA générative", objectifs: FICHE_IA_300.objectifs, source_deroule: d!.deroule,
    source_origine: "modifie", source_empreinte: empreinteDeroule(d!.deroule), format: "integral", reglages: { mode: "simple", source: { type: "deroule" } },
  }).select("id").single();
  const simpleId = cree!.id as string;
  const lignes = lignesSimples({ type: "deroule" }, d!.deroule);
  await service.from("elearning_transpositions").insert(lignes.map((l) => ({ ...l, elearning_id: simpleId })));
  const seq = lignes.filter((l) => l.decision === "elearning").map((l) => l.ordre);
  const sb = storyboardSimule(seq, FICHE_IA_300.objectifs.length);
  for (const [i, ecrans] of sb.ecrans.entries()) {
    const ordres = ecrans.map((_, k) => k + 1);
    const activites = activitesSimulees(i + 1, ordres);
    await service.from("elearning_ecrans").insert(lignesEcrans(i + 1, ecrans).map((l) => ({ ...l, elearning_id: simpleId, activite: activites.find((a) => a.ordre === l.ordre)?.activite ?? null })));
  }
  const fin = new Date().toISOString();
  await service.from("elearnings").update({
    storyboard: { ...sb.scenario, lancement: "simule", ecrits: 2, modele: "simule" }, etape: "production",
    validations: { transposition: { par: "e2e", nom: "Création automatique (mode simple)", le: fin }, storyboard: { par: "e2e", nom: "Création automatique (mode simple)", le: fin } },
    generation: { tache: "production", libelle: "Création du module", statut: "pret", debut: "simule", fin },
  }).eq("id", simpleId);

  await page.goto(`/elearning/${simpleId}`);
  await expect(page.getByRole("heading", { name: "Module créé en mode simple" })).toBeVisible();
  const etapes = page.getByRole("navigation", { name: "Étapes du module" }).getByRole("link");
  await expect(etapes).toHaveText([/Création/, /Relecture et corrections/, /Contrôle et export/]);
  await expect(page.getByText(`Chapitre 1 — ${sb.scenario.modules[0].titre}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Tout recréer" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ce que l’e-learning reprend de la formation" })).toHaveCount(0);
  await page.screenshot({ path: "docs/captures/elearning-simple.png", animations: "disabled" });
  await page.getByRole("link", { name: "Relire et corriger le module" }).click();
  await expect(page).toHaveURL(new RegExp(`/elearning/${simpleId}/production`));
  await expect(page.locator("iframe").first()).toBeVisible();
  await service.from("elearnings").delete().eq("id", simpleId);
});
