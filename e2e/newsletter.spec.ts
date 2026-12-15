// Newsletter des formateurs : un numéro publié est lu par un formateur, qui répond au quiz,
// voit son score et le corrigé ; l'équipe voit le suivi. Le numéro est préparé en base
// (la rédaction par l'IA est testée à part, sans appel à l'API).
import { test, expect } from "@playwright/test";
import { seConnecter, service } from "./outils";

const TITRE = "E2E Newsletter hiver";
let id: string;

async function nettoyer() {
  await service.from("newsletters").delete().like("titre", "E2E Newsletter%");
}

test.beforeAll(async () => {
  await nettoyer();
  const { data, error } = await service
    .from("newsletters")
    .insert({
      titre: TITRE,
      periode_debut: "2026-09-01",
      periode_fin: "2026-11-30",
      edito: "L’essentiel du trimestre pour vos séances.",
      rubriques: [{ titre: "Qualiopi : ce qui change", texte: "Un indicateur évolue.", sources: [{ url: "https://travail-emploi.gouv.fr/qualiopi", titre: "Ministère du Travail" }] }],
      quiz: Array.from({ length: 5 }, (_, i) => ({ question: `Question ${i + 1} sur la rubrique`, choix: ["Réponse A", "Réponse B", "Réponse C"] })),
      statut: "publiee",
      publiee_le: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw error;
  id = data.id;
  await service.from("newsletter_corriges").insert({
    newsletter_id: id,
    reponses: Array.from({ length: 5 }, () => ({ bonne: 1, explication: "C’est la réponse B." })),
  });
});
test.afterAll(nettoyer);

test("le formateur lit la newsletter, répond au quiz et voit son score", async ({ page }) => {
  await seConnecter(page, "formateur");
  await page.getByRole("link", { name: "Newsletter" }).click();
  await expect(page.getByRole("link", { name: TITRE })).toBeVisible();
  await page.getByRole("link", { name: TITRE }).click();
  await expect(page.getByRole("heading", { name: "Qualiopi : ce qui change" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ministère du Travail" })).toHaveAttribute("href", "https://travail-emploi.gouv.fr/qualiopi");

  // Quatre bonnes réponses (B), une fausse (A)
  for (let i = 1; i <= 5; i++) {
    const question = page.getByRole("group", { name: `${i}. Question ${i} sur la rubrique` });
    await question.getByLabel(i === 5 ? "Réponse A" : "Réponse B").check();
  }
  await page.getByRole("button", { name: "Valider mes réponses" }).click();
  await expect(page.getByTestId("score-quiz")).toHaveText("Votre score : 4 / 5");
  await expect(page.getByText("C’est la réponse B.").first()).toBeVisible();
});

test("l'équipe voit le suivi des réponses", async ({ page }) => {
  await seConnecter(page, "concepteur");
  await page.goto(`/newsletters/${id}`);
  await expect(page.getByRole("heading", { name: "Suivi du quiz" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "4 / 5" })).toBeVisible();
});
