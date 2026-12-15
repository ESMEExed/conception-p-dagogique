// Contrôles de mise en production, affichés à l'admin (Réglages → État du déploiement).
// Aucune valeur secrète n'est jamais renvoyée : seulement « présente / absente / incohérente ».

import { connexionParLienActive } from "./mot-de-passe";

export type Niveau = "ok" | "alerte" | "erreur";
export type Controle = { code: string; libelle: string; niveau: Niveau; detail: string };

/** Tables créées par la dernière migration de chaque étape : leur présence prouve que la base est à jour. */
export const TABLES_ATTENDUES = [
  "profils", "programmes", "versions", "imports", "idees", "veille_executions", "api_tokens", "pipeline_prompts", "newsletters",
] as const;

export type Sondes = {
  /** Origine de la requête en cours (adresse réellement utilisée). */
  origine: string;
  /** Tables absentes ou illisibles avec la clé service ; null si la clé service ne fonctionne pas. */
  tablesManquantes: string[] | null;
  nbAdmins: number | null;
  nbComptesDemo: number | null;
};

const present = (v: string | undefined) => Boolean(v && v.trim());

export type Env = Record<string, string | undefined>;

export function controlesDeploiement(env: Env, s: Sondes): Controle[] {
  const c: Controle[] = [];
  const local = /localhost|127\.0\.0\.1/.test(s.origine);

  const site = env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");
  c.push(
    !present(site)
      ? { code: "site", libelle: "Adresse publique", niveau: "erreur", detail: "NEXT_PUBLIC_SITE_URL n’est pas définie : les liens de connexion pointeraient vers localhost." }
      : site !== s.origine
        ? { code: "site", libelle: "Adresse publique", niveau: "alerte", detail: `NEXT_PUBLIC_SITE_URL vaut ${site} mais la page est ouverte sur ${s.origine}. Les liens de connexion mènent à la première.` }
        : !local && !site!.startsWith("https://")
          ? { code: "site", libelle: "Adresse publique", niveau: "erreur", detail: "L’adresse publique doit commencer par https://." }
          : { code: "site", libelle: "Adresse publique", niveau: "ok", detail: site! },
  );

  const supa = env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  c.push(
    !present(supa) || !present(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      ? { code: "supabase", libelle: "Projet Supabase", niveau: "erreur", detail: "NEXT_PUBLIC_SUPABASE_URL ou NEXT_PUBLIC_SUPABASE_ANON_KEY manquante." }
      : !local && /localhost|127\.0\.0\.1/.test(supa)
        ? { code: "supabase", libelle: "Projet Supabase", niveau: "erreur", detail: "Le site en ligne pointe vers une base Supabase locale." }
        : { code: "supabase", libelle: "Projet Supabase", niveau: "ok", detail: supa.replace(/^https?:\/\//, "") },
  );

  c.push(
    s.tablesManquantes === null
      ? { code: "base", libelle: "Base de données", niveau: "erreur", detail: "Clé service absente ou refusée (SUPABASE_SERVICE_ROLE_KEY) : impossible de vérifier la base." }
      : s.tablesManquantes.length
        ? { code: "base", libelle: "Base de données", niveau: "erreur", detail: `Schéma incomplet, tables absentes : ${s.tablesManquantes.join(", ")}. Exécuter supabase/deploiement/schema-complet.sql (ou les migrations manquantes).` }
        : { code: "base", libelle: "Base de données", niveau: "ok", detail: "Schéma à jour (toutes les étapes 1 à 8)." },
  );

  if (s.nbAdmins !== null) {
    c.push(
      s.nbAdmins === 0
        ? { code: "admins", libelle: "Administration", niveau: "erreur", detail: "Aucun compte admin actif." }
        : { code: "admins", libelle: "Administration", niveau: "ok", detail: `${s.nbAdmins} compte(s) admin actif(s).` },
    );
  }
  if (s.nbComptesDemo && !local) {
    c.push({ code: "demo", libelle: "Comptes de démonstration", niveau: "alerte", detail: `${s.nbComptesDemo} compte(s) @esme-forge.test présents en ligne : à désactiver dans Utilisateurs.` });
  }

  c.push({
    code: "connexion", libelle: "Connexion", niveau: "ok",
    detail: connexionParLienActive(env)
      ? "Par mot de passe (comptes créés dans Utilisateurs) ou par lien e-mail (serveur d’envoi requis)."
      : "Par mot de passe : comptes créés dans Utilisateurs, aucun e-mail nécessaire.",
  });

  c.push(
    present(env.ANTHROPIC_API_KEY)
      ? { code: "ia", libelle: "Clé API Claude", niveau: "ok", detail: "ANTHROPIC_API_KEY configurée (valeur jamais affichée)." }
      : { code: "ia", libelle: "Clé API Claude", niveau: "alerte", detail: "ANTHROPIC_API_KEY absente : génération de fiches, réécriture, idées, veille et pipeline indisponibles." },
  );

  const cron = env.CRON_SECRET ?? "";
  c.push(
    !present(cron)
      ? { code: "cron", libelle: "Veille hebdomadaire", niveau: "alerte", detail: "CRON_SECRET absent : la veille planifiée du lundi est refusée." }
      : cron.length < 16
        ? { code: "cron", libelle: "Veille hebdomadaire", niveau: "alerte", detail: "CRON_SECRET trop court (16 caractères minimum conseillés)." }
        : { code: "cron", libelle: "Veille hebdomadaire", niveau: "ok", detail: "CRON_SECRET configuré ; exécution chaque lundi à 5 h UTC (vercel.json)." },
  );

  c.push(
    present(env.PDF_CHROMIUM_PATH)
      ? { code: "pdf", libelle: "Export PDF", niveau: "ok", detail: "Chromium fourni par PDF_CHROMIUM_PATH." }
      : env.VERCEL || env.PDF_CHROMIUM === "serverless"
        ? { code: "pdf", libelle: "Export PDF", niveau: "ok", detail: "Chromium allégé pour Vercel (@sparticuz/chromium)." }
        : { code: "pdf", libelle: "Export PDF", niveau: "ok", detail: "Chromium installé avec Playwright (serveur local)." },
  );
  return c;
}
