// Étape 5 : règles de l'idéation, calcul du score, post-traitement de la sortie IA, export Excel.
import JSZip from "jszip";
import readXlsxFile from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { scoreTotal, validerPoids } from "@/lib/scoring";
import { moyenne, noteReponderee, noteSurPoids, sansArgentPublic, verifierIdee, type IdeeSaisie } from "@/lib/idees/regles";
import { traiterIdeesGenerees, type IdeesGenerees } from "@/lib/idees/generation";
import { ideesVersXlsx, type IdeeExport } from "@/lib/idees/export";
import { blocsSystemeIdeation, messageIdeation } from "@/lib/ia/prompts";
import { lettreColonne } from "@/lib/tableur";

const CRITERES = [
  { code: "alignement", libelle: "Alignement", poids: 20 },
  { code: "demande", libelle: "Demande marché", poids: 20 },
  { code: "urgence", libelle: "Urgence réglementaire", poids: 15 },
  { code: "differenciation", libelle: "Différenciation", poids: 15 },
  { code: "faisabilite", libelle: "Faisabilité ESME", poids: 15 },
  { code: "financabilite", libelle: "Finançabilité", poids: 15 },
];

const idee = (i: Partial<IdeeSaisie> = {}): IdeeSaisie => ({
  titre: "IA générative pour chefs de projet industriels",
  description: "Intégrer les assistants d’IA générative dans le pilotage de projets industriels.",
  enjeu: "IA et transformation numérique",
  secteur: "Industrie",
  thematique: "IA",
  catalogue: "socle",
  public_cible: "Chefs de projet, PMO",
  dispositifs: ["inter", "intra"],
  duree_indicative: "2 jours",
  arguments: [{ texte: "Forte demande des industriels", note_ids: [] }],
  risques: ["Évolution rapide des outils"],
  ...i,
});

describe("calcul du score", () => {
  it("additionne les notes bornées à leur poids, au dixième", () => {
    expect(scoreTotal([{ poids: 20, note: 16 }, { poids: 20, note: 14.5 }, { poids: 15, note: 12 }, { poids: 15, note: 9 }, { poids: 15, note: 15 }, { poids: 15, note: 7.25 }]))
      .toBe(73.8);
    expect(scoreTotal([{ poids: 20, note: 25 }, { poids: 15, note: -3 }])).toBe(20);
  });

  it("convertit une note sur 10 en note sur le poids du critère", () => {
    expect(noteSurPoids(8, 20)).toBe(16);
    expect(noteSurPoids(7.5, 15)).toBe(11.3); // 11,25 arrondi au dixième
    expect(noteSurPoids(12, 15)).toBe(15);
    expect(noteSurPoids(-1, 15)).toBe(0);
  });

  it("ré-échelonne une note quand le poids change (16/20 → 12/15)", () => {
    expect(noteReponderee(16, 20, 15)).toBe(12);
    expect(noteReponderee(9, 15, 20)).toBe(12);
    expect(noteReponderee(5, 0, 10)).toBe(0);
  });

  it("valide la pondération par défaut 20/20/15/15/15/15 et refuse une somme différente de 100", () => {
    expect(validerPoids(Object.fromEntries(CRITERES.map((c) => [c.code, c.poids])))).toBeNull();
    expect(validerPoids({ a: 50, b: 40 })).toMatch(/100/);
  });

  it("calcule une moyenne en ignorant les cellules vides", () => {
    expect(moyenne([10, null, 15, undefined])).toBe(12.5);
    expect(moyenne([null])).toBeNull();
  });
});

describe("règles d'exclusion et de périmètre", () => {
  it("accepte une idée dans le périmètre", () => {
    expect(verifierIdee(idee())).toEqual({ exclusion: null, alerte_plateau: false, erreurs: [] });
  });

  it.each([
    ["Maîtriser Excel et PowerPoint au quotidien", "bureautique"],
    ["Recrutement et marque employeur", "ressources humaines"],
    ["Coaching des managers de proximité", "coaching / supervision d'équipes"],
    ["Supervision d'équipes de maintenance", "coaching / supervision d'équipes"],
    ["Soins infirmiers en milieu industriel", "santé avancée"],
    ["Restauration collective : hygiène et cuisine", "restauration"],
    ["Devenir négociateur technico-commercial", "négociateur technico-commercial"],
  ])("rejette « %s » avec un motif visible (%s)", (titre, libelle) => {
    const v = verifierIdee(idee({ titre }));
    expect(v.exclusion).toBe(`Thématique hors périmètre : ${libelle}.`);
    expect(v.erreurs).toEqual([]);
  });

  it("l'exclusion porte sur le sujet, pas sur le public (des DRH peuvent suivre une formation IA)", () => {
    expect(verifierIdee(idee({ public_cible: "DRH, directeurs et managers" })).exclusion).toBeNull();
  });

  it("lève une alerte plateau technique, sauf en fabrication additive", () => {
    const plateau = { description: "Travaux pratiques sur machine et banc d'essai de moteurs." };
    expect(verifierIdee(idee({ ...plateau, thematique: "ENR" })).alerte_plateau).toBe(true);
    expect(verifierIdee(idee({ ...plateau, thematique: "FA" })).alerte_plateau).toBe(false);
    expect(verifierIdee(idee({ plateau: true, thematique: "PROJ" })).alerte_plateau).toBe(true);
  });

  it("exige le catalogue socle/niche et l'un des six enjeux ; proscrit « argent public »", () => {
    expect(verifierIdee(idee({ catalogue: null })).erreurs).toEqual(["Choisissez le catalogue : socle ou niche."]);
    expect(verifierIdee(idee({ enjeu: "Bien-être au travail" })).erreurs[0]).toMatch(/six enjeux/);
    expect(verifierIdee(idee({ arguments: [{ texte: "Financée par l’argent public", note_ids: [] }] })).erreurs[0]).toMatch(/argent public/);
    expect(sansArgentPublic(["Une phrase utile.", "Grâce à l'Argent Public."])).toEqual(["Une phrase utile."]);
  });
});

describe("post-traitement de la sortie du modèle", () => {
  const sortie: IdeesGenerees = {
    idees: [
      {
        titre: "Pilotez vos projets industriels avec l’IA générative.",
        description: "Former les chefs de projet aux assistants d’IA. Le tout payé par l’argent public.",
        objectif: "Rédiger un cahier des charges avec un assistant d’IA. Financé par l’argent public.",
        enjeu: "IA et transformation numérique",
        secteur: "Industrie",
        thematique: "IA",
        catalogue: "socle",
        public_cible: "Chefs de projet industriels",
        dispositifs: ["inter", "inter", "intra"],
        duree_indicative: "2 jours",
        arguments: [
          { texte: "Les offres d’emploi citent l’IA générative.", sources: ["N1", "n2 ", "N9"] },
          { texte: "Aucune formation équivalente au catalogue.", sources: [] },
          { texte: "Finançable via l’argent public.", sources: ["N1"] },
        ],
        risques: ["Outils qui évoluent vite"],
        plateau_technique: false,
        notes: [
          { critere: "alignement", note_sur_10: 9, justification: "Enjeu IA central." },
          { critere: "demande", note_sur_10: 8, justification: "Forte demande." },
          { critere: "urgence", note_sur_10: 4, justification: "Pas d’obligation." },
          { critere: "differenciation", note_sur_10: 7.5, justification: "Angle industriel." },
          { critere: "faisabilite", note_sur_10: 10, justification: "Intervenants disponibles." },
        ],
      },
      {
        titre: "Excel avancé pour ingénieurs",
        description: "Tableaux croisés et macros.",
        objectif: "",
        enjeu: "Performance industrielle",
        secteur: "Industrie",
        thematique: "XYZ",
        catalogue: "niche",
        public_cible: "Ingénieurs",
        dispositifs: [],
        duree_indicative: "1 jour",
        arguments: [],
        risques: [],
        plateau_technique: false,
        notes: [],
      },
    ],
  };
  const [ia, excel] = traiterIdeesGenerees(sortie, {
    reperes: new Map([["N1", "uuid-1"], ["N2", "uuid-2"]]),
    criteres: CRITERES,
    thematiques: ["IA", "FA", "PROJ"],
  });

  it("relie les arguments aux notes de veille citées et ignore les repères inconnus", () => {
    expect(ia.saisie.arguments[0]).toEqual({ texte: "Les offres d’emploi citent l’IA générative.", note_ids: ["uuid-1", "uuid-2"] });
    expect(ia.noteIds).toEqual(["uuid-1", "uuid-2"]);
  });

  it("retire les phrases contenant « argent public » et nettoie le titre", () => {
    expect(ia.saisie.arguments.map((a) => a.texte)).not.toContain("Finançable via l’argent public.");
    expect(ia.saisie.description).toBe("Former les chefs de projet aux assistants d’IA.");
    expect(ia.saisie.objectif).toBe("Rédiger un cahier des charges avec un assistant d’IA.");
    expect(ia.saisie.titre).toBe("Pilotez vos projets industriels avec l’IA générative");
    expect(ia.saisie.dispositifs).toEqual(["inter", "intra"]);
    expect(ia.verdict.erreurs).toEqual([]);
  });

  it("convertit les notes sur 10 en notes sur le poids actuel ; un critère non noté vaut 0", () => {
    expect(ia.scores.map((s) => s.note)).toEqual([18, 16, 6, 11.3, 15, 0]);
    expect(ia.scores.at(-1)!.justification).toMatch(/Non évalué/);
    expect(scoreTotal(ia.scores.map((s, i) => ({ ...s, poids: CRITERES[i].poids })))).toBe(66.3);
  });

  it("rejette l'idée hors périmètre proposée par le modèle et écarte une thématique inconnue", () => {
    expect(excel.verdict.exclusion).toBe("Thématique hors périmètre : bureautique.");
    expect(excel.saisie.thematique).toBeNull();
  });
});

describe("prompt d'idéation", () => {
  it("met en cache règles, critères, signature et catalogue (un seul point de cache, en dernier)", async () => {
    const blocs = await blocsSystemeIdeation(
      { thematiques: [{ code: "IA", libelle: "Intelligence artificielle", famille: "NUM" }], formations: [{ ref: "IA 300", titre: "Exploitez l’IA", duree_jours: 1, modalite: "Présentiel" }] },
      CRITERES,
    );
    expect(blocs.map((b) => Boolean(b.cache_control))).toEqual([false, false, false, true]);
    const texte = blocs.map((b) => b.text).join("\n");
    expect(texte).toMatch(/bureautique, ressources humaines/);
    expect(texte).toMatch(/- financabilite : Finançabilité/);
    expect(texte).toMatch(/IA 300 \| Exploitez l’IA/);
    expect(texte).not.toMatch(/\b20\b.*poids/); // les poids n'entrent pas dans le préfixe mis en cache
  });

  it("présente les notes de veille avec leurs repères et les notes de terrain", () => {
    const m = messageIdeation({
      nombre: 3,
      notesTerrain: "Un client industriel cherche à former ses chefs de projet à l’IA.",
      notesVeille: [{ repere: "N1", titre: "Hausse des offres IA", resume: "Résumé", sources: ["https://exemple.fr/a"] }],
      catalogue: "niche",
    });
    expect(m).toMatch(/<note repere="N1">/);
    expect(m).toMatch(/Sources : https:\/\/exemple\.fr\/a/);
    expect(m).toMatch(/<notes_terrain>/);
    expect(m).toMatch(/Propose 3 idées/);
    expect(m).toMatch(/Catalogue : niche/);
  });
});

describe("export Excel", () => {
  const base: Omit<IdeeExport, "titre" | "scores" | "score_total"> = {
    statut: "proposee", catalogue: "socle", enjeu: "IA et transformation numérique", secteur: "Industrie", thematique: "IA",
    public_cible: "Chefs de projet", dispositifs: ["inter", "poei"], duree_indicative: "2 jours", alerte_plateau: false,
    motif_rejet: null, arguments: [{ texte: "Argument <1> & \"2\"" }], risques: ["Risque"], created_at: "2026-12-14T10:00:00Z",
  };
  const scores = (n: number[]) => CRITERES.map((c, i) => ({ critere: c.code, note: n[i] }));

  it("écrit une ligne par idée et une ligne de moyennes (formule et valeur)", async () => {
    const octets = await ideesVersXlsx(
      [
        { ...base, titre: "Idée A", scores: scores([18, 16, 6, 12, 15, 9]), score_total: 76 },
        { ...base, titre: "Idée B", statut: "rejetee", motif_rejet: "Thématique hors périmètre : bureautique.", scores: scores([10, 10, 9, 6, 15, 3]), score_total: 53 },
        { ...base, titre: "Idée C (non notée)", scores: [], score_total: null },
      ],
      CRITERES,
    );
    const lignes = await readXlsxFile(Buffer.from(octets));
    const donnees = lignes[0].data;
    const entete = donnees[0] as string[];
    expect(entete.slice(0, 4)).toEqual(["Idée", "Objectif", "Statut", "Catalogue"]);
    expect(entete).toContain("Alignement (/20)");
    expect(entete).toContain("Note /100");
    expect(donnees).toHaveLength(5); // en-tête + 3 idées + moyennes

    const col = (nom: string) => entete.indexOf(nom);
    expect(donnees[1][col("Dispositifs")]).toBe("Inter-entreprises, POEI");
    expect(donnees[1][col("Arguments")]).toBe("• Argument <1> & \"2\"");
    expect(donnees[2][col("Statut")]).toBe("Rejetée");
    expect(donnees[2][col("Motif de rejet")]).toBe("Thématique hors périmètre : bureautique.");

    const moyennes = donnees[4];
    expect(moyennes[0]).toBe("Moyenne (2 idée(s) notée(s))");
    expect(moyennes[col("Alignement (/20)")]).toBe(14);
    expect(moyennes[col("Différenciation (/15)")]).toBe(9);
    expect(moyennes[col("Note /100")]).toBe(64.5);

    // La cellule porte aussi la formule, recalculée par le tableur à l'ouverture
    const xml = await (await JSZip.loadAsync(octets)).file("xl/worksheets/sheet1.xml")!.async("string");
    const c = lettreColonne(col("Note /100"));
    expect(xml).toContain(`<f>IFERROR(ROUND(AVERAGE(${c}2:${c}4),1),&quot;&quot;)</f>`);
  });

  it("numérote les colonnes comme un tableur", () => {
    expect([0, 25, 26, 27, 51, 52].map(lettreColonne)).toEqual(["A", "Z", "AA", "AB", "AZ", "BA"]);
  });
});
