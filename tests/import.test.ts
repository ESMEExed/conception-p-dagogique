import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import type { Fiche } from "@/lib/fiche/schema";
import { controler } from "@/lib/fiche/regles";
import { ficheVersDocx } from "@/lib/export/docx";
import { analyserFiche } from "@/lib/import/document";
import { lireFichier, typeDe, type Lecture } from "@/lib/import/lecture";
import { convertirLigne, lireDispositifs, lireDuree, normaliserRef, type ContexteConversion } from "@/lib/import/conversion";
import { ligneEntetes, suggererCorrespondances, versTableau, type Correspondances } from "@/lib/import/tableau";

const SOURCES = path.resolve(import.meta.dirname, "../sources");
const source = (nom: string) => new Uint8Array(readFileSync(path.join(SOURCES, nom)));

const THEMATIQUES = [
  { code: "ENR", libelle: "Smart grids – ENR" },
  { code: "PV", libelle: "Smart grids – ENR" },
  { code: "FA", libelle: "Fabrication additive" },
  { code: "IA", libelle: "Intelligence artificielle" },
  { code: "CYB", libelle: "Cybersécurité" },
  { code: "PROJ", libelle: "Management de projets complexes" },
];
const LIBELLES = [...new Set(THEMATIQUES.map((t) => t.libelle))];
const ctx = (defauts: Partial<ContexteConversion["defauts"]> = {}): ContexteConversion => ({
  thematiques: THEMATIQUES,
  defauts: { thematique: "", catalogue: "socle", modalite: "Présentiel", ...defauts },
});
/** Pour une feuille « document », les colonnes sont déjà des champs Forge. */
const identite = (colonnes: string[]): Correspondances => Object.fromEntries(colonnes.map((c) => [c, c])) as Correspondances;

describe("utilitaires de conversion", () => {
  it("lit les durées sous leurs différentes formes", () => {
    expect(lireDuree("½ journée")).toBe(0.5);
    expect(lireDuree("Demi-journée")).toBe(0.5);
    expect(lireDuree("0,5")).toBe(0.5);
    expect(lireDuree("2 jours consécutifs")).toBe(2);
    expect(lireDuree("3 j")).toBe(3);
    expect(lireDuree("14 h")).toBe(2);
    expect(lireDuree("1 journée (7 heures)")).toBe(1);
    expect(lireDuree("7 heures (1 jour)")).toBe(1);
    expect(lireDuree("à définir")).toBeNull();
  });

  it("normalise les références", () => {
    expect(normaliserRef("IA300")).toBe("IA 300");
    expect(normaliserRef("Réf. : proj-210")).toBe("PROJ 210");
    expect(normaliserRef("N° 12")).toBeNull();
    // Codes ESME des formations spécifiques
    expect(normaliserRef("ia100x2")).toBe("IA 100X2");
    expect(normaliserRef("Réf. : CYB 100 X 1")).toBe("CYB 100X1");
    expect(normaliserRef("IA 100X")).toBeNull(); // sans numéro : le numéro reste à attribuer
  });

  it("reconnaît les dispositifs", () => {
    expect(lireDispositifs("Inter / Intra, POEI")).toEqual(["inter", "intra", "poei"]);
    expect(lireDispositifs("Reconversion - VAE")).toEqual(["reconversion_vae"]);
    expect(lireDispositifs("")).toEqual([]);
  });

  it("reconnaît le type de fichier par son extension", () => {
    expect(typeDe("Catalogue.XLSX")).toBe("xlsx");
    expect(typeDe("fiche.pdf")).toBe("pdf");
    expect(typeDe("ancien.xls")).toBeNull();
  });
});

describe("tableaux", () => {
  it("trouve la ligne d'en-têtes sous un titre de feuille et écarte les lignes vides", () => {
    const donnees = [
      ["Catalogue IA 2027", null, null],
      ["Réf.", "Formation", "Durée (j)"],
      ["IA 500", "Pilotez vos agents IA", 2],
      [null, null, null],
      ["A. PRENDRE EN MAIN L'IA", null, null],
    ];
    expect(ligneEntetes(donnees)).toBe(1);
    const t = versTableau(donnees);
    expect(t.colonnes).toEqual(["Réf.", "Formation", "Durée (j)"]);
    expect(t.lignes.map((l) => l.numero)).toEqual([3, 5]);
    expect(t.lignes[0].valeurs).toEqual({ "Réf.": "IA 500", Formation: "Pilotez vos agents IA", "Durée (j)": "2" });
  });

  it("propose une correspondance pour les colonnes usuelles, chaque champ une seule fois", () => {
    const c = suggererCorrespondances([
      "Réf.", "Formation", "Domaine", "Pourquoi c'est pertinent pour ESME", "Public", "Durée (j)", "Durée (h)", "Évolution", "Statut",
    ]);
    expect(c).toEqual({
      "Réf.": "ref",
      Formation: "titre",
      Domaine: "",
      "Pourquoi c'est pertinent pour ESME": "note_conception",
      Public: "public_cible",
      "Durée (j)": "duree",
      "Durée (h)": "duree_heures",
      "Évolution": "note_conception",
      Statut: "",
    });
  });

  it("convertit une ligne de tableau sans inventer le contenu manquant", () => {
    const corr: Correspondances = { "Réf.": "ref", Formation: "titre", Public: "public_cible", "Durée (h)": "duree_heures", Pourquoi: "note_conception" };
    const r = convertirLigne(
      { "Réf.": "IA500", Formation: "Pilotez vos agents IA", Public: "Chefs de projet", "Durée (h)": "14", Pourquoi: "Demande clients BTP" },
      corr,
      ctx(),
    );
    expect(r.statut).toBe("pret");
    if (r.statut !== "pret") return;
    expect(r.ref).toBe("IA 500");
    expect(r.fiche).toMatchObject({ thematique: "IA", duree_jours: 2, public_cible: "Chefs de projet", objectifs: [], programme: [] });
    expect(r.fiche.prerequis).toEqual(["Auto-positionnement individuel initial."]);
    expect(r.fiche.note_conception).toBe("Pourquoi : Demande clients BTP");
    expect(r.avertissements.join(" ")).toMatch(/À compléter : objectif général, objectifs pédagogiques/);
  });

  it("ignore les intertitres et exige une thématique", () => {
    expect(convertirLigne({ A: "", B: "A. PRENDRE EN MAIN L'IA" }, { A: "titre", B: "" }, ctx()).statut).toBe("ignoree");
    const sans = convertirLigne({ T: "Pilotez la qualité" }, { T: "titre" }, ctx());
    expect(sans).toMatchObject({ statut: "erreur" });
    expect(convertirLigne({ T: "Pilotez la qualité" }, { T: "titre" }, ctx({ thematique: "PROJ" }))).toMatchObject({
      statut: "pret",
      fiche: { thematique: "PROJ" },
    });
  });

  it("ignore les lignes de total", () => {
    const corr: Correspondances = { R: "ref", T: "titre", D: "duree" };
    expect(convertirLigne({ R: "Total", T: "50 formations", D: "72,5" }, corr, ctx({ thematique: "IA" }))).toMatchObject({ statut: "ignoree" });
  });

  it("met un programme sans séquences dans une séquence unique, un point par ligne", () => {
    const r = convertirLigne({ T: "Pilotez", P: "Module 1 : cadrage\nModule 2 : pilotage" }, { T: "titre", P: "programme" }, ctx({ thematique: "PROJ" }));
    expect(r.statut === "pret" && r.fiche.programme).toEqual([
      { titre: "Programme", intro: "", points: [{ label: "Module 1", texte: "cadrage" }, { label: "Module 2", texte: "pilotage" }] },
    ]);
  });

  it("donne priorité au préfixe de la référence sur la colonne thématique", () => {
    const r = convertirLigne({ R: "CYB 999", T: "Pilotez", Th: "IA" }, { R: "ref", T: "titre", Th: "thematique" }, ctx());
    expect(r).toMatchObject({ statut: "pret", ref: "CYB 999", fiche: { thematique: "CYB" } });
  });
});

describe("classeur Excel réel (Catalogue IA Robotique ESME 2027)", () => {
  let lecture: Lecture;
  beforeAll(async () => {
    lecture = await lireFichier("Catalogue IA Robotique ESME 2027 tableau.xlsx", source("Catalogue IA Robotique ESME 2027 tableau.xlsx"));
  });

  it("lit tous les onglets et détecte l'en-tête sous le titre", () => {
    const cat = lecture.feuilles.find((f) => f.nom === "Catalogue 2027")!;
    expect(lecture.type).toBe("xlsx");
    expect(lecture.feuilles.length).toBeGreaterThanOrEqual(5);
    expect(cat.entete).toBe(1);
    expect(cat.colonnes.slice(0, 2)).toEqual(["Réf.", "Formation"]);
    expect(cat.lignes.length).toBeGreaterThan(30);
  });

  it("convertit les lignes en fiches IA, en ignorant les intertitres", () => {
    const cat = lecture.feuilles.find((f) => f.nom === "Catalogue 2027")!;
    const corr = suggererCorrespondances(cat.colonnes);
    const resultats = cat.lignes.map((l) => convertirLigne(l.valeurs, corr, ctx({ thematique: "IA" })));
    const prets = resultats.filter((r) => r.statut === "pret");
    expect(prets.length).toBeGreaterThan(30);
    expect(resultats.filter((r) => r.statut === "erreur")).toEqual([]);
    for (const r of prets) {
      expect(r.fiche.titre).not.toBe("");
      expect(r.fiche.duree_jours).toBeGreaterThan(0);
    }
  });
});

describe("catalogue PDF réel", () => {
  let lecture: Lecture;
  beforeAll(async () => {
    lecture = await lireFichier("ESME-EE Catalogue 2027.pdf", source("ESME-EE Catalogue 2027.pdf"), LIBELLES);
  });

  it("reconnaît une fiche par page de programme", () => {
    const fiches = lecture.feuilles[0];
    expect(fiches.document).toBe(true);
    expect(fiches.lignes.length).toBeGreaterThanOrEqual(45);
    expect(fiches.lignes.every((l) => /^[A-Z]{2,5} \d{3}$/.test(l.valeurs.ref))).toBe(true);
    expect(fiches.lignes.some((l) => /Nous contacter/.test(l.valeurs.titre))).toBe(false);
  });

  it("reconstitue la fiche IA 300 (p. 34) à l'identique du catalogue", () => {
    const fiches = lecture.feuilles[0];
    const p34 = fiches.lignes.find((l) => l.numero === 34)!;
    const r = convertirLigne(p34.valeurs, identite(fiches.colonnes), ctx());
    expect(r.statut).toBe("pret");
    if (r.statut !== "pret") return;
    const f = r.fiche;
    expect(r.ref).toBe("IA 300");
    expect(p34.valeurs.sous_thematique).toBe("Intelligence artificielle");
    for (const champ of ["titre", "thematique", "duree_jours", "public_cible", "objectif_general", "objectifs", "prerequis", "les_plus"] as const) {
      expect(f[champ], champ).toEqual(FICHE_IA_300[champ]);
    }
    expect(f.modalite.toLowerCase()).toBe(FICHE_IA_300.modalite.toLowerCase());
    expect(f.programme.map((s) => s.titre.toLowerCase())).toEqual(FICHE_IA_300.programme.map((s) => s.titre.toLowerCase()));
    expect(f.programme.map((s) => s.titre)).toContain("La méthode R·C·T·F·C·E");
    expect(f.programme.map((s) => s.points)).toEqual(FICHE_IA_300.programme.map((s) => s.points));
    expect(f.programme.map((s) => s.intro)).toEqual(FICHE_IA_300.programme.map((s) => s.intro));
    expect(controler(f).filter((a) => a.niveau === "bloquant")).toEqual([]);
  });

  it("ne prend pas la sous-thématique imprimée en bas de page impaire pour un « Les + »", () => {
    const p35 = lecture.feuilles[0].lignes.find((l) => l.numero === 35)!.valeurs;
    expect(p35.ref).toBe("IA 310");
    expect(p35.sous_thematique).toBe("Intelligence artificielle");
    expect(p35.les_plus.split("\n")).toEqual([
      "Une pédagogie d’atelier, couvrant l’amont et l’aval du rendez-vous commercial.",
      "Les participants repartent avec une feuille de route IA co-construite et des fiches mémo.",
    ]);
    const tous = lecture.feuilles[0].lignes.flatMap((l) => l.valeurs.les_plus.split("\n"));
    expect(tous.filter((x) => x && x === x.toLocaleUpperCase("fr-FR"))).toEqual([]);
  });

  it("lit la durée et la modalité des fiches longues", () => {
    const proj = lecture.feuilles[0].lignes.find((l) => l.valeurs.ref === "PROJ 100")!;
    const r = convertirLigne(proj.valeurs, identite(lecture.feuilles[0].colonnes), ctx());
    expect(r).toMatchObject({ statut: "pret", fiche: { thematique: "PROJ", duree_jours: 4, modalite: "Présentiel" } });
  });
});

describe("fiches individuelles « Fiche Prog » (PDF, gabarit antérieur)", () => {
  const TH = [...THEMATIQUES, { code: "HT", libelle: "Réseaux et infrastructures" }, { code: "STK", libelle: "Smart grids – ENR" }];
  const lire = async (nom: string) => {
    const l = await lireFichier(nom, source(`fiches-prog/${nom}`), [...new Set(TH.map((t) => t.libelle))]);
    expect(l.feuilles[0].lignes, nom).toHaveLength(1); // la page 2 complète la fiche, elle n'en crée pas une autre
    const r = convertirLigne(l.feuilles[0].lignes[0].valeurs, identite(l.feuilles[0].colonnes), { ...ctx(), thematiques: TH });
    if (r.statut !== "pret") throw new Error(`${nom} : ${r.message}`);
    return r;
  };

  it("CYB 100 : titres éclatés, public sur plusieurs lignes, programme en page 2", async () => {
    const { fiche: f, ref } = await lire("Fiche_Prog_CYB_100.pdf");
    expect(ref).toBe("CYB 100");
    expect(f.titre).toBe("Pilotez la cybersécurité au niveau stratégique");
    expect(f.public_cible).toMatch(/^Dirigeants, CEO, membres du COMEX, .*non technique$/);
    expect(f.duree_jours).toBe(1);
    expect(f.objectifs).toHaveLength(7);
    expect(f.methodes[0]).toBe("Apports stratégiques ciblés accessibles à un public non technique");
    expect(f.programme.map((s) => s.titre)).toEqual([
      "Contexte stratégique", "Évolution des risques", "Rôle du dirigeant et cadre réglementaire", "Gouvernance cyber",
      "Gestion des risques", "Outils, acteurs et partenaires", "Audit et évaluation de maturité", "Table ronde stratégique",
      "Continuité et gestion de crise",
    ]);
    expect(f.les_plus).toHaveLength(2);
  });

  it("FA 410 : « 7 heures (1 jour) », titre imprimé sous les méthodes", async () => {
    const { fiche: f } = await lire("Fiche_Prog_FA_410.pdf");
    expect(f.duree_jours).toBe(1);
    expect(f.titre).toBe("Intégrer la Fabrication Additive dans vos processus de création produit");
    expect(f.prerequis[0]).toBe("Une connaissance des logiciels de modélisation volumique est nécessaire.");
    expect(f.methodes).toHaveLength(3);
  });

  it("HT 300 : titres de modules en lettres espacées écartés", async () => {
    const { fiche: f } = await lire("Fiche_Prog_HT_300.pdf");
    expect(f.duree_jours).toBe(4);
    expect(f.programme.map((s) => s.titre)).toContain("Constitution BT des postes");
    expect(f.programme.every((s) => !/\b\p{L} \p{L} \p{L}\b/u.test(s.titre))).toBe(true);
  });

  it("CYB 100X1 : code ESME conservé, thématique déduite du préfixe, séquences numérotées", async () => {
    const r = await lire("Fiche_Prog_CYB_100X1.pdf");
    expect(r.ref).toBe("CYB 100X1");
    expect(r.fiche.thematique).toBe("CYB");
    expect(r.fiche.titre).toBe("Les règles de base en matière de cybersécurité");
    expect(r.fiche.programme[0].titre).toBe("Historique et définitions (1h)");
    expect(r.avertissements.join(" ")).not.toMatch(/CYB 100X1/);
  });

  it("PV 250 : titres de séquences en lettres espacées recomposés, « L E S + : » reconnu", async () => {
    const { fiche: f } = await lire("Fiche_Prog_PV_250.pdf");
    expect(f.programme.map((s) => s.titre)).toEqual([
      "Rappels techniques et marché français",
      "Valorisation financière de la production",
      "Maîtrise des risques en phase de conception",
      "Maîtrise des risques en phase d’exploitation",
    ]);
    expect(f.les_plus).toHaveLength(2);
  });

  it("PROJ 240 : préfixe « Executive Bootcamp : » gardé dans le titre, sous-titres devenus libellés", async () => {
    const { fiche: f } = await lire("Fiche_Prog_PROJ_240.pdf");
    expect(f.titre).toBe("Executive Bootcamp : savoir négocier un marché sous pression");
    expect(f.programme.map((s) => s.titre)).toEqual([
      "La crise sous l’angle du contrat", "Sauver un projet a la dérive", "Négocier un marché sous pression",
    ]);
    expect(f.programme[0].points[0]).toEqual({
      label: "Les mécanismes contractuels classiques",
      texte: "Présentation des outils et processus habituels pour la résolution des différends contractuels, limites desdits processus.",
    });
  });

  it("PROJ 230 : programme imprimé avant sa rubrique, repris sous les infos utiles", async () => {
    const { fiche: f } = await lire("Fiche_Prog_PROJ_230.pdf");
    expect(f.programme.map((s) => s.titre)).toEqual([
      "Les enjeux stratégiques du contract management",
      "Les réflexes contractuels des managers performants",
      "Mise en pratique et consolidation des acquis",
    ]);
    expect(f.programme[1].points.map((p) => p.label)).toContain("La traçabilité : clé de la preuve".replace(" : ", " – "));
  });

  it("STK 100 : titre sur deux lignes avec « : », sous-titres sans puces", async () => {
    const { fiche: f } = await lire("Fiche_Prog_STK_100.pdf");
    expect(f.titre).toBe("Le stockage d'énergie : un nouveau relais de croissance");
    expect(f.programme[1].points.map((p) => p.label)).toEqual(["Point de livraison", "Architecture HTA", "Installation basse-tension"]);
    expect(f.programme[1].points[2].texte).toBe(
      "Tensions BT utilisées, alimentation des auxiliaires. Exercice : travail sur schémas unifilaire d’installations de stockage stand-alone.",
    );
  });

  it("PROJ 220 et IA 420 : mention « (RUN 1) » rattachée au titre, « évaluation finale » mal orthographiée écartée", async () => {
    const proj = (await lire("Fiche_Prog_PROJ_220.pdf")).fiche;
    expect(proj.programme.map((s) => s.titre)).toEqual([
      "Cadrage, prise en main et première simulation (RUN 1)",
      "Consolidation, réadaptation et deuxième simulation (RUN 2)",
    ]);
    expect(proj.programme.every((s) => s.points.length === 5)).toBe(true);
    const ia = (await lire("Fiche_Prog_IA_420.pdf")).fiche;
    expect(ia.programme.map((s) => s.titre)).toHaveLength(3);
    expect(ia.programme[2].points.map((p) => p.label)).toContain("Restitution collective");
  });
});

describe("document Word", () => {
  it("relit une fiche exportée par ESME Forge (aller-retour)", async () => {
    const octets = await ficheVersDocx(
      FICHE_IA_300,
      "IA 300",
      { contact: "Nous contacter : 01 56 20 62 04", referente_handicap: "Aude Bosvieux", contact_handicap: "", nda: "11941432494", nda_mention: "" },
    );
    const lecture = await lireFichier("IA 300.docx", new Uint8Array(octets), LIBELLES);
    const feuille = lecture.feuilles[0];
    const r = convertirLigne(feuille.lignes[0].valeurs, identite(feuille.colonnes), ctx());
    expect(r.statut).toBe("pret");
    if (r.statut !== "pret") return;
    expect(r.ref).toBe("IA 300");
    const sansInterne = (f: Fiche) => {
      const { titre, thematique, duree_jours, modalite, public_cible, objectif_general, objectifs, prerequis, methodes, programme, les_plus } = f;
      return { titre, thematique, duree_jours, modalite, public_cible, objectif_general, objectifs, prerequis, methodes, programme, les_plus };
    };
    const [attendu, obtenu] = [sansInterne(FICHE_IA_300), sansInterne(r.fiche)];
    // « Aucun prérequis » est imprimé avec la formule du modèle, relue telle quelle.
    attendu.prerequis = ["Aucun prérequis n’est exigé.", "Auto-positionnement individuel initial."];
    expect(obtenu).toEqual(attendu);
  });

  it("relit le titre d'une fiche exportée sans référence (« RÉF : à attribuer »)", async () => {
    const octets = await ficheVersDocx({ ...FICHE_IA_300, titre: "Pilotez vos données" }, null,
      { contact: "", referente_handicap: "Aude Bosvieux", contact_handicap: "", nda: "11941432494", nda_mention: "" });
    const lecture = await lireFichier("sans ref.docx", new Uint8Array(octets), LIBELLES);
    const valeurs = lecture.feuilles[0].lignes[0].valeurs;
    expect(valeurs.titre).toBe("Pilotez vos données");
    expect(valeurs.ref).toBe("");
    expect(valeurs.duree).toBe("½ journée (3,5 h)");
  });

  it("relit les rubriques du modèle IA 100X21 (proposition, intervenants, suite de parcours)", async () => {
    const fiche = {
      ...FICHE_IA_300,
      proposition: "« Cap IA » : des usages utiles et maîtrisés. Un parcours progressif sur vos cas réels.",
      intervenants: "Formatrice experte en IA générative, ESME Executive Education.",
      suite_parcours: ["IA 310 : Automatiser ses tâches", "IA 420 : Créer une assistance IA"],
    };
    const octets = await ficheVersDocx(fiche, "IA 300",
      { contact: "Nous contacter : 01 56 20 62 04", referente_handicap: "Aude Bosvieux", contact_handicap: "", nda: "11941432494", nda_mention: "" });
    const lecture = await lireFichier("IA 300.docx", new Uint8Array(octets), LIBELLES);
    const feuille = lecture.feuilles[0];
    const r = convertirLigne(feuille.lignes[0].valeurs, identite(feuille.colonnes), ctx());
    expect(r.statut).toBe("pret");
    if (r.statut !== "pret") return;
    expect(r.fiche.proposition).toBe(fiche.proposition);
    expect(r.fiche.intervenants).toBe(fiche.intervenants);
    expect(r.fiche.suite_parcours).toEqual(fiche.suite_parcours);
    expect(r.fiche.objectif_general).toBe(FICHE_IA_300.objectif_general);
    expect(r.fiche.objectifs).toEqual(FICHE_IA_300.objectifs);
  });

  it("refuse un texte qui n'est pas une fiche", () => {
    expect(analyserFiche("Compte rendu de réunion\nPoints divers\nObjectifs pédagogiques", "paragraphes")).toBeNull();
  });
});
