// Connexion réelle par lien magique, via la boîte de test locale (Mailpit).
import { expect, type Page } from "@playwright/test";

export const MAILPIT = "http://127.0.0.1:54324";

export async function viderBoite() {
  await fetch(`${MAILPIT}/api/v1/messages`, { method: "DELETE" });
}

async function lienMagique(email: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const { messages } = await r.json();
    if (messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const lien = (msg.Text as string).match(/https?:\/\/\S+/)?.[0];
      if (lien) return lien.replace(/&amp;/g, "&");
    }
    await new Promise((res) => setTimeout(res, 500));
  }
  throw new Error(`Aucun e-mail reçu pour ${email}`);
}

export async function seConnecter(page: Page, role: string) {
  const email = `${role}@esme-forge.test`;
  await viderBoite();
  await page.goto("/connexion?mode=lien");
  // Le serveur d'authentification refuse deux liens pour la même adresse à moins d'une seconde
  // d'intervalle : quand deux tests se suivent avec le même compte, on attend puis on réessaie.
  for (let essai = 0; ; essai++) {
    // React vide le formulaire après chaque envoi : on ressaisit l'adresse à chaque tentative.
    await page.getByLabel("Adresse e-mail professionnelle").fill(email);
    const reponse = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/connexion");
    await page.getByRole("button", { name: "Recevoir mon lien de connexion" }).click();
    await reponse;
    const envoye = page.getByRole("status").filter({ hasText: "lien de connexion vient d’être envoyé" });
    const refuse = page.getByRole("alert").filter({ hasText: "Réessayez" });
    await expect(envoye.or(refuse)).toBeVisible();
    if (await envoye.isVisible()) break;
    if (essai >= 5) throw new Error(`Envoi du lien refusé pour ${email}`);
    await page.waitForTimeout(2500);
  }
  await page.goto(await lienMagique(email));
  await expect(page.getByRole("navigation", { name: "Navigation principale" })).toBeVisible();
}

// Données de test créées directement en base (clé service locale), puis supprimées.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { FICHE_IA_300 } from "../src/lib/fiche/exemples";

for (const ligne of readFileSync(".env.local", "utf8").split("\n")) {
  const m = ligne.match(/^([A-Z_]+)="?(.*?)"?$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
export const service = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false },
});

const TYPES = ["public_cible", "objectif_general", "objectifs", "prerequis", "methodes", "programme", "les_plus", "plateau_technique", "note_conception"] as const;

/** Copie de la fiche IA 300 en brouillon, pour éditer sans toucher à la fiche de référence. */
export async function creerProgrammeTest(titre: string): Promise<{ id: string; sections: Record<string, string> }> {
  const f = FICHE_IA_300;
  const { data: p, error } = await service
    .from("programmes")
    .insert({
      titre, thematique: "IA", duree_jours: f.duree_jours, duree_heures: f.duree_jours * 7, modalite: f.modalite,
      catalogue: f.catalogue, dispositifs: f.dispositifs, version_courante: 1, origine: "import",
    })
    .select("id")
    .single();
  if (error) throw error;
  const { data: s } = await service
    .from("programme_sections")
    .insert(TYPES.map((type, ordre) => ({ programme_id: p.id, type, ordre, contenu: { valeur: f[type] } })))
    .select("id, type");
  await service.from("versions").insert({ programme_id: p.id, numero: 1, snapshot: { ...f, titre }, motif: "TEST création" });
  return { id: p.id, sections: Object.fromEntries((s ?? []).map((x) => [x.type, x.id])) };
}

export async function supprimerProgrammesTest() {
  await service.from("programmes").delete().like("titre", "E2E %");
}
