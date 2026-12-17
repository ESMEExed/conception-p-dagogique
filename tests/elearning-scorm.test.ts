import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { assemblerCours, type CoursLecteur } from "@/lib/elearning/lecteur";
import { FICHIERS_LECTEUR, LIMITE_SUSPEND_12, controlesExport, coursDuModule, manifeste12, nomSur, tailleMaxSuspend } from "@/lib/elearning/scorm";
import { paquetScorm12 } from "@/lib/elearning/paquet-scorm";
import type { Ecran } from "@/lib/elearning/storyboard";
import { activitesSimulees } from "./fixtures/activites";
import { storyboardSimule } from "./fixtures/storyboard";

const require = createRequire(import.meta.url);
type Etat = { p: number; v: Record<number, number>; r: Record<number, number> };
const Coeur = require("../public/elearning-lecteur/lecteur.js") as {
  encoderEtat: (e: Etat, n: number) => string;
  decoderEtat: (t: string, n: number, pages: number) => Etat;
  tailleMaxEtat: (n: number, pages: number) => number;
};
type Info = { position: number; score: number | null; termine: boolean; evalue: boolean; seuil: number };
const Suivi = require("../public/elearning-lecteur/suivi-scorm.js") as {
  trouverAPI: (f: object) => object | null;
  dureeScorm12: (ms: number) => string;
  statut12: (i: Partial<Info>) => string;
  creerSuivi12: (f: object) => {
    actif: boolean; message?: string; charger: () => string; sauver: (t: string, i: Info) => void;
    interaction: (i: { id: string; type: string; note: number }) => void; terminer: () => void;
  };
};

/** Plateforme SCORM 1.2 simulée : mémorise les valeurs et le journal des appels. */
function plateforme(depart: Record<string, string> = {}) {
  const cmi: Record<string, string> = { "cmi.core.lesson_status": "not attempted", "cmi.interactions._count": "0", ...depart };
  const appels: string[] = [];
  const API = {
    LMSInitialize: () => { appels.push("init"); return "true"; },
    LMSGetValue: (k: string) => cmi[k] ?? "",
    LMSSetValue: (k: string, v: string) => { cmi[k] = v; if (/^cmi\.interactions\.(\d+)\.id$/.test(k)) cmi["cmi.interactions._count"] = String(Number(k.split(".")[2]) + 1); return "true"; },
    LMSCommit: () => { appels.push("commit"); return "true"; },
    LMSFinish: () => { appels.push("finish"); return "true"; },
  };
  return { API, cmi, appels };
}
const fenetre = (o: object = {}) => {
  const ecouteurs: Record<string, () => void> = {};
  const f = { addEventListener: (t: string, fn: () => void) => { ecouteurs[t] = fn; }, sessionStorage: { getItem: () => null, setItem: () => undefined }, ...o } as Record<string, unknown>;
  if (!("parent" in o)) f.parent = f;
  return { f, ecouteurs };
};

describe("état de progression compact (suspend_data)", () => {
  it("aller-retour fidèle, sans réponse libre", () => {
    const e: Etat = { p: 37, v: { 0: 1, 1: 1, 2: 1, 5: 1 }, r: { 1: 0.5, 2: -1, 5: 1 } };
    const t = Coeur.encoderEtat(e, 10);
    expect(t).toBe("1.11.1k-00u");
    expect(Coeur.decoderEtat(t, 10, 50)).toEqual(e);
  });

  it("un état illisible ou d'un autre module repart du début", () => {
    expect(Coeur.decoderEtat('{"p":3}', 5, 10)).toEqual({ p: 0, v: {}, r: {} });
    expect(Coeur.decoderEtat("", 5, 10)).toEqual({ p: 0, v: {}, r: {} });
    expect(Coeur.decoderEtat("1.zz.uuuuuuuuuu", 3, 10).p).toBe(9);
  });

  it("le plus long parcours possible est calculé comme dans le lecteur, et tient dans 4096 caractères", () => {
    const n = 120, pages = n + 8;
    const tout: Etat = { p: pages - 1, v: {}, r: {} };
    for (let i = 0; i < n; i++) { tout.v[i] = 1; tout.r[i] = 0.35; }
    expect(Coeur.encoderEtat(tout, n)).toHaveLength(Coeur.tailleMaxEtat(n, pages));
    const cours = { modules: Array.from({ length: 6 }, () => ({ ecrans: Array.from({ length: 20 }, () => ({})) })) } as unknown as CoursLecteur;
    expect(tailleMaxSuspend(cours)).toBe(Coeur.tailleMaxEtat(120, 2 + 6 + 120));
    expect(tailleMaxSuspend(cours)).toBeLessThan(LIMITE_SUSPEND_12);
  });
});

describe("liaison SCORM 1.2", () => {
  it("trouve l'API dans les fenêtres parentes, puis dans la fenêtre d'ouverture", () => {
    const { API } = plateforme();
    const haut = fenetre({ API }).f;
    const milieu = fenetre({ parent: haut }).f;
    expect(Suivi.trouverAPI(fenetre({ parent: milieu }).f)).toBe(API);
    const ouvreur = fenetre({ API }).f;
    expect(Suivi.trouverAPI(fenetre({ opener: ouvreur }).f)).toBe(API);
    expect(Suivi.trouverAPI(fenetre().f)).toBeNull();
  });

  it("durée au format SCORM 1.2 et statut selon la règle", () => {
    expect(Suivi.dureeScorm12(3_725_400)).toBe("01:02:05");
    expect(Suivi.dureeScorm12(0)).toBe("00:00:00");
    expect(Suivi.statut12({ termine: false, evalue: true, score: 100, seuil: 80 })).toBe("incomplete");
    expect(Suivi.statut12({ termine: true, evalue: true, score: 80, seuil: 80 })).toBe("passed");
    expect(Suivi.statut12({ termine: true, evalue: true, score: 79, seuil: 80 })).toBe("failed");
    expect(Suivi.statut12({ termine: true, evalue: true, score: null, seuil: 80 })).toBe("incomplete");
    expect(Suivi.statut12({ termine: true, evalue: false, score: null, seuil: 80 })).toBe("completed");
  });

  it("sans plateforme : mode aperçu annoncé", () => {
    const s = Suivi.creerSuivi12(fenetre().f);
    expect(s.actif).toBe(false);
    expect(s.message).toMatch(/Aucune plateforme de formation détectée/);
  });

  it("lancement, enregistrement à chaque écran, réussite gardée, interactions, fin unique avec temps de session", () => {
    const lms = plateforme({ "cmi.suspend_data": "1.3.1" });
    const { f, ecouteurs } = fenetre({ API: lms.API });
    const s = Suivi.creerSuivi12(f);
    expect(s.actif).toBe(true);
    expect(lms.cmi["cmi.core.lesson_status"]).toBe("incomplete");
    expect(s.charger()).toBe("1.3.1");
    s.sauver("1.4.11", { position: 4, score: null, termine: false, evalue: true, seuil: 80 });
    expect(lms.cmi).toMatchObject({ "cmi.suspend_data": "1.4.11", "cmi.core.lesson_location": "4", "cmi.core.lesson_status": "incomplete" });
    s.interaction({ id: "M1E3", type: "choice", note: 1 });
    s.interaction({ id: "M1E4", type: "matching", note: 0.5 });
    expect(lms.cmi).toMatchObject({ "cmi.interactions.0.id": "M1E3", "cmi.interactions.0.result": "correct", "cmi.interactions.1.result": "0.5", "cmi.interactions.1.type": "matching" });
    s.sauver("1.9.uu", { position: 9, score: 90, termine: true, evalue: true, seuil: 80 });
    expect(lms.cmi).toMatchObject({ "cmi.core.lesson_status": "passed", "cmi.core.score.raw": "90", "cmi.core.score.max": "100" });
    s.sauver("1.2.uu", { position: 2, score: 90, termine: false, evalue: true, seuil: 80 });
    expect(lms.cmi["cmi.core.lesson_status"]).toBe("passed");
    ecouteurs.pagehide();
    ecouteurs.beforeunload();
    expect(lms.appels.filter((a) => a === "finish")).toHaveLength(1);
    expect(lms.cmi["cmi.core.session_time"]).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(lms.cmi["cmi.core.exit"]).toBe("suspend");
  });

  it("un échec est transmis ; un parcours terminé sort sans « suspend »", () => {
    const lms = plateforme();
    const { f } = fenetre({ API: lms.API });
    const s = Suivi.creerSuivi12(f);
    s.sauver("1.9.aa", { position: 9, score: 40, termine: true, evalue: true, seuil: 80 });
    expect(lms.cmi["cmi.core.lesson_status"]).toBe("failed");
    s.terminer();
    expect(lms.cmi["cmi.core.exit"]).toBe("");
  });
});

describe("paquet SCORM 1.2", () => {
  const { scenario, ecrans } = storyboardSimule([1, 2, 3], 2);
  const lignes: (Ecran & { activite?: unknown })[] = ecrans.flatMap((liste, i) =>
    liste.map((x, j) => {
      const { a_verifier, ...contenu } = x;
      return { id: `0000000${i}-0000-4000-8000-00000000000${j}`, module: i + 1, ordre: j + 1, contenu, a_verifier: a_verifier.map((texte) => ({ texte })), modifie_main: false };
    }),
  );
  for (const m of [1, 2]) for (const a of activitesSimulees(m, lignes.filter((l) => l.module === m).map((l) => l.ordre))) lignes.find((l) => l.module === m && l.ordre === a.ordre)!.activite = a.activite;
  const cours = assemblerCours({
    id: "12345678-aaaa-4bbb-8ccc-1234567890ab", titre: "Répondre à un appel d’offres", objectifs: ["Décider", "Chiffrer"], prerequis: [], storyboard: scenario, ecrans: lignes,
    mentions: { referente_handicap: "Aude Bosvieux", contact_handicap: "aude.bosvieux@esme.fr", nda: "11941432494", nda_mention: "Cet enregistrement ne vaut pas agrément de l’État" },
    assistance: { technique: "Par courriel, sous 48 h ouvrées" }, seuil: 80, essais: 2, motsParMinute: 200, apercu: true,
  });

  it("noms de fichiers sûrs", () => {
    expect(nomSur("Répondre à un « appel » d’offres !")).toBe("repondre-a-un-appel-d-offres");
    expect(nomSur("   ")).toBe("module");
    for (const f of FICHIERS_LECTEUR) expect(f).toMatch(/^[A-Za-z0-9/._-]+$/);
  });

  it("manifeste : SCORM 1.2, un SCO, tous les fichiers, seuil", () => {
    const m = manifeste12({ identifiant: "esme-1234", titre: "A & B <c>", seuil: 80, fichiers: ["index.html", "lecteur.js"] });
    expect(m).toContain("<schemaversion>1.2</schemaversion>");
    expect(m).toContain('adlcp:scormtype="sco" href="index.html"');
    expect(m).toContain("<adlcp:masteryscore>80</adlcp:masteryscore>");
    expect(m).toContain("<title>A &amp; B &lt;c&gt;</title>");
    expect(m).toContain('<file href="lecteur.js"/>');
  });

  it("contrôles : bloquant au-delà de 4096 caractères, avertissements utiles", () => {
    expect(controlesExport(cours).filter((c) => c.niveau === "bloquant")).toEqual([]);
    const enorme = { ...cours, modules: [{ ...cours.modules[0], ecrans: Array.from({ length: 4100 }, () => cours.modules[0].ecrans[0]) }] };
    expect(controlesExport(enorme)[0]).toMatchObject({ niveau: "bloquant" });
    const sansActivite = { ...cours, assistance: {}, modules: [{ ...cours.modules[0], ecrans: cours.modules[0].ecrans.map((e) => ({ ...e, activite: null, notee: false })) }] };
    const messages = controlesExport(sansActivite).map((c) => c.message).join("\n");
    expect(messages).toMatch(/sans activité produite/);
    expect(messages).toMatch(/completed/);
    expect(messages).toMatch(/Assistance technique et pédagogique à renseigner/);
  });

  it("un module seul", () => {
    const m2 = coursDuModule(cours, 2);
    expect(m2.modules).toHaveLength(1);
    expect(m2.titre).toMatch(/— Module 2 : Chiffrer et rédiger$/);
    expect(m2.duree_min).toBe(cours.modules[1].duree_min);
  });

  it("ZIP autonome : manifeste à la racine, lecteur et police inclus, aucune adresse ni identifiant interne", async () => {
    const zip = unzipSync(await paquetScorm12(cours));
    const noms = Object.keys(zip).sort();
    expect(noms).toEqual(["imsmanifest.xml", "index.html", ...FICHIERS_LECTEUR].sort());
    for (const n of noms) expect(n).toMatch(/^[A-Za-z0-9/._-]+$/);
    const page = strFromU8(zip["index.html"]);
    expect(page.indexOf('src="suivi-scorm.js"')).toBeGreaterThan(0);
    expect(page.indexOf('src="suivi-scorm.js"')).toBeLessThan(page.indexOf('src="lecteur.js"'));
    expect(page).not.toContain("<base");
    expect(page).not.toContain("Aperçu de travail");
    expect(page).not.toMatch(/https?:\/\//);
    expect(page).not.toContain("12345678-aaaa");
    expect(page).not.toMatch(/0000000\d-0000/);
    expect(page).toContain('"id":"M1-E1"');
    expect(page).toContain("11941432494");
    for (const f of ["lecteur.js", "suivi-scorm.js", "lecteur.css"]) {
      const t = strFromU8(zip[f]);
      expect(t, f).not.toMatch(/https?:\/\//);
      expect(t, f).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
    }
    expect(strFromU8(zip["imsmanifest.xml"])).toContain('identifier="ESME-esme-12345678"');
    expect(zip["polices/kumbh-sans-latin-400-normal.woff2"].length).toBeGreaterThan(1000);
  });
});
