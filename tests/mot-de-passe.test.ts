import { describe, expect, it } from "vitest";
import { connexionParLienActive, genererMotDePasse, mdpProvisoire, NouveauMotDePasse } from "../src/lib/mot-de-passe";
import { controlesDeploiement } from "../src/lib/deploiement";

describe("mot de passe provisoire", () => {
  it("16 caractères sans ambiguïté, en 4 groupes, tous différents", () => {
    const tirages = Array.from({ length: 200 }, genererMotDePasse);
    for (const m of tirages) {
      expect(m).toMatch(/^[a-km-np-zA-HJ-NP-Z2-9]{4}(-[a-km-np-zA-HJ-NP-Z2-9]{4}){3}$/);
      expect(m).not.toMatch(/[01lIO]/);
    }
    expect(new Set(tirages).size).toBe(tirages.length);
  });
  it("drapeau lu dans app_metadata seulement s'il vaut true", () => {
    expect(mdpProvisoire({ role: "admin", mdp_provisoire: true })).toBe(true);
    expect(mdpProvisoire({ mdp_provisoire: false })).toBe(false);
    expect(mdpProvisoire({ mdp_provisoire: "true" })).toBe(false);
    expect(mdpProvisoire(undefined)).toBe(false);
  });
});

describe("nouveau mot de passe choisi par la personne", () => {
  const erreur = (mdp: string, confirmation = mdp) => {
    const r = NouveauMotDePasse.safeParse({ mdp, confirmation });
    return r.success ? null : r.error.issues[0].message;
  };
  it("12 caractères minimum, confirmation identique, pas une répétition", () => {
    expect(erreur("court")).toMatch(/12 caractères/);
    expect(erreur("une phrase de passe", "une phrase de pass")).toMatch(/pas identiques/);
    expect(erreur("aaaaaaaaaaaaaa")).toMatch(/trop simple/);
    expect(erreur("x".repeat(80))).toMatch(/72/);
    expect(erreur("la forge pédagogique 2027")).toBeNull();
  });
});

describe("lien de connexion par e-mail", () => {
  it("actif en local, désactivé en ligne sauf CONNEXION_PAR_LIEN=1", () => {
    expect(connexionParLienActive({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" })).toBe(true);
    expect(connexionParLienActive({ NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co" })).toBe(false);
    expect(connexionParLienActive({ NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co", CONNEXION_PAR_LIEN: "1" })).toBe(true);
    expect(connexionParLienActive({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", CONNEXION_PAR_LIEN: "0" })).toBe(false);
  });
  it("l'état du déploiement indique le mode de connexion", () => {
    const sondes = { origine: "https://forge.example.fr", tablesManquantes: [], nbAdmins: 1, nbComptesDemo: 0 };
    const detail = controlesDeploiement({ NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co" }, sondes).find((c) => c.code === "connexion")!.detail;
    expect(detail).toMatch(/aucun e-mail/);
  });
});
