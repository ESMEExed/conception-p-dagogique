import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
  ActiviteIA, GENRES_POSSIBLES, ProductionModuleIA, estNotee, grapheBranches, problemesActivite, resumeActivite, retenirActivites,
  type Activite,
} from "@/lib/elearning/activites";
import { assemblerCours, jsonDansScript, lireActivite, pageLecteur } from "@/lib/elearning/lecteur";
import { messageActivitesModule } from "@/lib/elearning/prompts";
import { TYPES_ACTIVITE } from "@/lib/elearning/regles";
import type { Ecran } from "@/lib/elearning/storyboard";
import { ACTIVITES, TRI_ORDRE, activitesSimulees } from "./fixtures/activites";
import { storyboardSimule } from "./fixtures/storyboard";

const require = createRequire(import.meta.url);
const Coeur = require("../public/elearning-lecteur/lecteur.js") as {
  normaliser: (t: string) => string;
  trouJuste: (s: string, r: string[]) => boolean;
  noteEssai: (essai: number, reussi: boolean) => number;
  construirePages: (c: { modules: { ecrans: unknown[] }[] }) => { k: string; m?: number; e?: number; n?: number }[];
  noteFinale: (c: { modules: { ecrans: { evaluation: string; notee: boolean }[] }[] }, r: (number | undefined)[]) => number | null;
};

const copie = <T,>(x: T): T => structuredClone(x);

describe("activités : formes et problèmes", () => {
  it("chaque activité de démonstration est valide et sans problème", () => {
    for (const a of [...Object.values(ACTIVITES), TRI_ORDRE]) {
      expect(ActiviteIA.safeParse(a).success).toBe(true);
      expect(problemesActivite(a), a.genre).toEqual([]);
      expect(resumeActivite(a)).not.toBe("");
    }
  });

  it("chaque type d'activité du storyboard a une forme jouable", () => {
    for (const t of TYPES_ACTIVITE) expect(GENRES_POSSIBLES[t].length).toBeGreaterThan(0);
    expect(estNotee("qcm")).toBe(true);
    expect(estNotee("production")).toBe(false);
    expect(estNotee("information")).toBe(false);
  });

  it("QCM : bonne réponse unique exigée, feedback obligatoire", () => {
    const a = copie(ACTIVITES.qcm) as Extract<Activite, { genre: "qcm" }>;
    a.questions[0].choix[1].correct = true;
    a.questions[1].choix[0].feedback = " ";
    const p = problemesActivite(a);
    expect(p).toContain("Question 1 : il faut exactement une bonne réponse.");
    expect(p).toContain("Question 2 : un choix n’a pas de feedback.");
  });

  it("texte à trous : autant de trous que de réponses", () => {
    const a = copie(ACTIVITES.trous) as Extract<Activite, { genre: "trous" }>;
    a.texte += " Et le [3].";
    expect(problemesActivite(a)[0]).toMatch(/3 trou\(s\) pour 2/);
  });

  it("embranchements : impasses, nœuds orphelins et liens cassés détectés", () => {
    const a = copie(ACTIVITES.branches) as Extract<Activite, { genre: "branches" }>;
    a.noeuds.push({ id: "n3", situation: "Boucle", choix: [{ texte: "Recommencer", vers: "n3", feedback: "…" }] });
    a.noeuds[1].choix[1].vers = "n3";
    a.noeuds.push({ id: "n4", situation: "Jamais vu", choix: [{ texte: "?", vers: "x9", feedback: "…" }] });
    const g = grapheBranches(a);
    expect(g.impasses).toEqual(["n3"]);
    expect(g.inatteignables).toEqual(["n4"]);
    expect(g.inconnus).toEqual(["x9"]);
    const p = problemesActivite(a);
    expect(p.some((x) => x.startsWith("Impasses"))).toBe(true);
    expect(p.some((x) => x.startsWith("Nœuds jamais atteints"))).toBe(true);
  });

  it("embranchements : une fin réussie doit être atteignable", () => {
    const a = copie(ACTIVITES.branches) as Extract<Activite, { genre: "branches" }>;
    a.fins[0].reussite = false;
    expect(problemesActivite(a)).toContain("Aucune fin réussie n’est atteignable.");
  });

  it("décisions, erreurs, tri, production : garde-fous", () => {
    const d = copie(ACTIVITES.decisions) as Extract<Activite, { genre: "decisions" }>;
    d.dossier = [];
    expect(problemesActivite(d)).toContain("Le dossier est vide.");
    const e = copie(ACTIVITES.erreurs) as Extract<Activite, { genre: "erreurs" }>;
    e.segments.forEach((s) => (s.erreur = false));
    expect(problemesActivite(e)).toContain("Le document ne contient aucune erreur à trouver.");
    const t = copie(ACTIVITES.tri) as Extract<Activite, { genre: "tri" }>;
    t.elements[0].categorie = "Autre";
    expect(problemesActivite(t)[0]).toMatch(/Attestation/);
    const o = copie(TRI_ORDRE) as Extract<Activite, { genre: "tri" }>;
    o.elements[2].rang = 5;
    expect(problemesActivite(o)).toContain("Les rangs ne forment pas une suite 1, 2, 3…");
    const p = copie(ACTIVITES.production) as Extract<Activite, { genre: "production" }>;
    p.grille = p.grille.slice(0, 1);
    p.exemple_expert = "";
    expect(problemesActivite(p)).toEqual(["La grille d’auto-évaluation a moins de deux critères.", "Pas d’exemple d’expert."]);
  });
});

describe("activités : sortie de l'IA", () => {
  it("le schéma de sortie accepte un module complet", () => {
    expect(ProductionModuleIA.safeParse({ ecrans: activitesSimulees(1, [1, 2, 3]) }).success).toBe(true);
  });

  it("garde les écrans connus, une fois, jamais ceux corrigés à la main", () => {
    const ecrans = [
      { ordre: 1, type_activite: "scenario_embranchements", activite_modifiee: false },
      { ordre: 2, type_activite: "qcm", activite_modifiee: true },
      { ordre: 3, type_activite: "recherche_erreurs", activite_modifiee: false },
      { ordre: 4, type_activite: "tri_classement", activite_modifiee: false },
    ];
    const r = retenirActivites(ecrans, [
      { ordre: 1, activite: ACTIVITES.branches },
      { ordre: 1, activite: ACTIVITES.qcm },
      { ordre: 2, activite: ACTIVITES.qcm },
      { ordre: 3, activite: ACTIVITES.qcm },
      { ordre: 9, activite: ACTIVITES.qcm },
    ]);
    expect(r.retenues.map((x) => [x.ordre, x.activite.genre])).toEqual([[1, "branches"], [3, "qcm"]]);
    expect(r.hors_type).toEqual([3]);
    expect(r.manquants).toEqual([4]);
  });

  it("la demande liste les écrans et la forme attendue", () => {
    const m = messageActivitesModule(2, 3, "Chiffrer", [{
      ordre: 4, titre: "Le piège", mouvement: "mise_en_situation", intention: "…", type_activite: "recherche_erreurs", genres: ["erreurs"],
      contenu: "Un mémoire", reponses: "", evaluation: "formative", branchements: "", medias: "",
    }]);
    expect(m).toContain("E4 — Le piège");
    expect(m).toContain("Forme à produire : erreurs");
    expect(m).toContain('numero="2" total="3"');
  });
});

describe("lecteur : cœur (même code que dans le paquet)", () => {
  it("compare les réponses sans tenir compte des accents, de la casse ni de la ponctuation", () => {
    expect(Coeur.normaliser("  Délai ! ")).toBe("delai");
    expect(Coeur.trouJuste("CRITÈRES.", ["critères"])).toBe(true);
    expect(Coeur.trouJuste("", ["x"])).toBe(false);
    expect(Coeur.trouJuste("prix", ["critères"])).toBe(false);
  });

  it("note : 1 au premier essai, 0,5 ensuite, 0 si jamais réussi", () => {
    expect(Coeur.noteEssai(1, true)).toBe(1);
    expect(Coeur.noteEssai(2, true)).toBe(0.5);
    expect(Coeur.noteEssai(2, false)).toBe(0);
  });

  it("pages : accueil, ouverture de chaque module, écrans, bilan", () => {
    const p = Coeur.construirePages({ modules: [{ ecrans: [1, 2] }, { ecrans: [3] }] });
    expect(p.map((x) => x.k)).toEqual(["accueil", "module", "ecran", "ecran", "module", "ecran", "fin"]);
    expect(p[5]).toMatchObject({ m: 1, e: 0, n: 2 });
  });

  it("score : écrans d'évaluation finale notés, à défaut les formatives", () => {
    const C = { modules: [{ ecrans: [
      { evaluation: "formative", notee: true }, { evaluation: "finale", notee: true }, { evaluation: "finale", notee: true }, { evaluation: "finale", notee: false },
    ] }] };
    expect(Coeur.noteFinale(C, [])).toBeNull();
    expect(Coeur.noteFinale(C, [0, 1, 0.5, -1])).toBe(75);
    const sansFinale = { modules: [{ ecrans: [{ evaluation: "formative", notee: true }, { evaluation: "formative", notee: true }] }] };
    expect(Coeur.noteFinale(sansFinale, [1, undefined])).toBe(100);
  });
});

describe("lecteur : assemblage et page", () => {
  const { scenario, ecrans } = storyboardSimule([1, 2, 3], 2);
  const lignes: (Ecran & { activite?: unknown })[] = ecrans.flatMap((liste, i) =>
    liste.map((x, j) => {
      const { a_verifier, ...contenu } = x;
      return { id: `e${i}${j}`, module: i + 1, ordre: j + 1, contenu, a_verifier: a_verifier.map((texte) => ({ texte })), modifie_main: false };
    }),
  );
  const acts = activitesSimulees(1, lignes.filter((l) => l.module === 1).map((l) => l.ordre));
  for (const a of acts) lignes.find((l) => l.module === 1 && l.ordre === a.ordre)!.activite = a.activite;
  lignes[lignes.length - 1].activite = { genre: "inconnu" };
  const mentions = { referente_handicap: "Aude Bosvieux", contact_handicap: "aude.bosvieux@esme.fr", nda: "11941432494", nda_mention: "Cet enregistrement ne vaut pas agrément de l’État" };

  const cours = assemblerCours({
    id: "x", titre: "Répondre à un appel d’offres <b>", objectifs: ["Décider", "Chiffrer"], prerequis: [], storyboard: scenario,
    ecrans: lignes, mentions, assistance: {}, seuil: 80, essais: 2, motsParMinute: 200, apercu: true,
  });

  it("modules, identifiants, durées calculées et écrans notés", () => {
    expect(cours.modules).toHaveLength(2);
    expect(cours.modules[0].ecrans[0].ident).toBe("M1-E1");
    expect(cours.modules[0].ecrans[0].activite?.genre).toBe("branches");
    expect(cours.modules[0].ecrans[0].notee).toBe(true);
    const prod = cours.modules[0].ecrans.at(-1)!;
    expect(prod.activite?.genre).toBe("production");
    expect(prod.notee).toBe(false);
    expect(cours.duree_min).toBe(cours.modules[0].duree_min + cours.modules[1].duree_min);
    expect(cours.modules[0].duree_min).toBeGreaterThan(5);
  });

  it("une activité illisible est ignorée (le lecteur la signale en aperçu)", () => {
    expect(lireActivite({ genre: "inconnu" })).toBeNull();
    expect(cours.modules[1].ecrans.at(-1)!.activite).toBeNull();
  });

  it("la page n'a aucune ressource externe et ne peut pas être détournée par le contenu", () => {
    const html = pageLecteur({ ...cours, modules: [{ ...cours.modules[0], titre: "</script><script>alert(1)</script>" }] }, "/elearning-lecteur/");
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;b&gt;</title>");
    expect(html).toContain('<base href="/elearning-lecteur/">');
    expect(html).toContain('id="donnees-cours"');
    for (const id of ["annonce", "scene", "contenu", "prec", "suiv", "pos", "barre", "sommaire", "animations"]) expect(html).toContain(`id="${id}"`);
    const json = html.match(/id="donnees-cours">([\s\S]*?)<\/script>/)![1];
    expect(JSON.parse(json).modules[0].titre).toBe("</script><script>alert(1)</script>");
    expect(jsonDansScript("<!--&-->")).toBe('"\\u003c!--\\u0026--\\u003e"');
  });

  it("dans le paquet, les fichiers sont à côté de la page (pas d'adresse de base)", () => {
    expect(pageLecteur({ ...cours, apercu: false })).not.toContain("<base");
    expect(pageLecteur({ ...cours, apercu: false })).not.toContain("Aperçu de travail");
  });
});
