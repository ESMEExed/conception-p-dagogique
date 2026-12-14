import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://localhost:3000",
    locale: "fr-FR",
    trace: "off",
    // Sans locale UTF-8 (conteneurs de CI), Chromium remplace tout nom de fichier accentué
    // par « download » : les exports « Déroulé - … .xlsx » ne seraient plus vérifiables.
    launchOptions: { env: { ...process.env, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } },
  },
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000/connexion",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
