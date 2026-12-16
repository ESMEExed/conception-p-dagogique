import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { controlesDeploiement, type Env, type Sondes } from "../src/lib/deploiement";
import { modeChromium } from "../src/lib/export/navigateur-pdf";
import { schemaComplet } from "../scripts/schema-complet.mjs";

const PROD = {
  NEXT_PUBLIC_SITE_URL: "https://forge.example.fr/",
  NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  ANTHROPIC_API_KEY: "x",
  CRON_SECRET: "0123456789abcdef0123",
  VERCEL: "1",
};
const SONDES: Sondes = { origine: "https://forge.example.fr", tablesManquantes: [], nbAdmins: 1, nbComptesDemo: 0 };
const niveaux = (env: Env, s: Partial<Sondes> = {}) =>
  Object.fromEntries(controlesDeploiement(env, { ...SONDES, ...s }).map((c) => [c.code, c.niveau]));

describe("contrôles de mise en production", () => {
  it("configuration complète : tout est OK, PDF serverless sur Vercel", () => {
    const c = controlesDeploiement(PROD, SONDES);
    expect(c.every((x) => x.niveau === "ok")).toBe(true);
    expect(c.find((x) => x.code === "pdf")!.detail).toMatch(/sparticuz/);
  });
  it("aucune valeur secrète dans les messages", () => {
    const texte = JSON.stringify(controlesDeploiement({ ...PROD, CRON_SECRET: "court" }, SONDES));
    expect(texte).not.toContain("0123456789abcdef");
    expect(texte).not.toContain("court\"");
    expect(texte).not.toContain("anon\"");
  });
  it("adresse publique absente, différente ou en http", () => {
    expect(niveaux({ ...PROD, NEXT_PUBLIC_SITE_URL: "" }).site).toBe("erreur");
    expect(niveaux(PROD, { origine: "https://autre.vercel.app" }).site).toBe("alerte");
    expect(niveaux({ ...PROD, NEXT_PUBLIC_SITE_URL: "http://forge.example.fr" }, { origine: "http://forge.example.fr" }).site).toBe("erreur");
  });
  it("base locale en ligne, schéma incomplet, clé service refusée, pas d'admin", () => {
    expect(niveaux({ ...PROD, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" }).supabase).toBe("erreur");
    const c = controlesDeploiement(PROD, { ...SONDES, tablesManquantes: ["pipeline_prompts"] }).find((x) => x.code === "base")!;
    expect(c.niveau).toBe("erreur");
    expect(c.detail).toContain("pipeline_prompts");
    expect(niveaux(PROD, { tablesManquantes: null }).base).toBe("erreur");
    expect(niveaux(PROD, { nbAdmins: 0 }).admins).toBe("erreur");
  });
  it("clé API, secret du Cron et comptes de démonstration", () => {
    expect(niveaux({ ...PROD, ANTHROPIC_API_KEY: "" }).ia).toBe("alerte");
    expect(niveaux({ ...PROD, CRON_SECRET: undefined }).cron).toBe("alerte");
    expect(niveaux({ ...PROD, CRON_SECRET: "court" }).cron).toBe("alerte");
    expect(niveaux(PROD, { nbComptesDemo: 4 }).demo).toBe("alerte");
    expect(niveaux({ ...PROD, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }, { origine: "http://localhost:3000", nbComptesDemo: 4 }).demo).toBeUndefined();
  });
  it("choix du Chromium de l'export PDF", () => {
    expect(modeChromium({ PDF_CHROMIUM_PATH: "/opt/chromium" })).toBe("chemin");
    expect(modeChromium({ VERCEL: "1" })).toBe("serverless");
    expect(modeChromium({ PDF_CHROMIUM: "serverless" })).toBe("serverless");
    expect(modeChromium({})).toBe("local");
  });
});

describe("schéma complet pour Supabase cloud", () => {
  it("est à jour avec les migrations (sinon : npm run db:schema-complet)", () => {
    expect(readFileSync("supabase/deploiement/schema-complet.sql", "utf8")).toBe(schemaComplet());
  });
  it("contient toutes les migrations dans une transaction et les marque appliquées", () => {
    const sql = schemaComplet() as string;
    expect(sql.startsWith("-- ESME Forge")).toBe(true);
    expect(sql).toMatch(/^begin;$/m);
    expect(sql.trim().endsWith("commit;")).toBe(true);
    expect(sql).toContain("('20261220000001', 'pipeline')");
    expect(sql.indexOf("20261214000001_socle.sql")).toBeLessThan(sql.indexOf("20261220000001_pipeline.sql"));
  });
});

describe("e-mails de connexion", () => {
  it("liens token_hash vers /auth/callback, en français", () => {
    const lien = readFileSync("supabase/templates/lien-magique.html", "utf8");
    expect(lien).toContain("{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email");
    expect(lien).toContain("lien de connexion");
    const invit = readFileSync("supabase/templates/invitation.html", "utf8");
    expect(invit).toContain("{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=invite");
  });
});

describe("export PDF sur Vercel", () => {
  it("embarque les fichiers de playwright-core lus à l'exécution", async () => {
    const { default: config } = await import("../next.config");
    const inclus = Object.values(config.outputFileTracingIncludes ?? {}).flat();
    expect(inclus).toContain("./node_modules/playwright-core/browsers.json");
    expect(inclus).toContain("./node_modules/@sparticuz/chromium/bin/**");
  });
});
