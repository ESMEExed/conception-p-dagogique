import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { FicheSchema, SECTIONS, depuisSections, versSections, type Fiche } from "@/lib/fiche/schema";
import {
  PREREQUIS_FINAL,
  controler,
  libelleDuree,
  normaliser,
  prochaineRef,
  titreALImperatif,
} from "@/lib/fiche/regles";
import { blocsSystemeConception, messageDemande } from "@/lib/ia/prompts";
import { ficheVersDocx } from "@/lib/export/docx";
import { enTeteTelechargement } from "@/lib/export/nom-fichier";

const fiche = (modif: Partial<Fiche> = {}): Fiche => ({ ...structuredClone(FICHE_IA_300), ...modif });
const regles = (f: Fiche) => controler(f).map((a) => `${a.niveau}:${a.regle}`);

describe("fiche de référence IA 300", () => {
  it("respecte le schéma et ne déclenche aucune alerte bloquante", () => {
    expect(FicheSchema.parse(FICHE_IA_300)).toEqual(FICHE_IA_300);
    expect(regles(FICHE_IA_300).filter((r) => r.startsWith("bloquant"))).toEqual([]);
  });

  it("se découpe en sections et se reconstitue à l'identique", () => {
    const sections = versSections(FICHE_IA_300);
    expect(sections.map((s) => s.type)).toEqual([...SECTIONS]);
    const { titre, thematique, duree_jours, modalite, catalogue, dispositifs } = FICHE_IA_300;
    expect(depuisSections({ titre, thematique, duree_jours, modalite, catalogue, dispositifs }, sections)).toEqual(FICHE_IA_300);
  });
});

describe("normalisation au format catalogue", () => {
  it("termine toujours les prérequis par l'auto-positionnement, sans doublon", () => {
    const f = normaliser(fiche({ prerequis: ["Connaître la gestion de projet", "Auto-positionnement individuel initial"] }));
    expect(f.prerequis).toEqual(["Connaître la gestion de projet.", PREREQUIS_FINAL]);
  });

  it("retire l'introduction des méthodes et la séquence d'évaluation si le modèle les a écrites", () => {
    const f = normaliser(
      fiche({
        methodes: ["Une pédagogie active et expérientielle combinant :", "Études de cas"],
        programme: [...FICHE_IA_300.programme, { titre: "Évaluation individuelle finale des acquis", intro: "", points: [] }],
      }),
    );
    expect(f.methodes).toEqual(["Études de cas"]);
    expect(f.programme).toHaveLength(FICHE_IA_300.programme.length);
  });

  it("arrondit la durée à la demi-journée", () => {
    expect(normaliser(fiche({ duree_jours: 1.3 })).duree_jours).toBe(1.5);
    expect(normaliser(fiche({ duree_jours: 0.2 })).duree_jours).toBe(0.5);
  });
});

describe("contrôle des règles ESME", () => {
  it("bloque l'expression « argent public »", () => {
    const f = fiche({ objectif_general: "Optimiser l'usage de l'argent public dans les projets" });
    expect(regles(f)).toContain("bloquant:argent_public");
  });

  it("bloque les thématiques hors périmètre", () => {
    expect(regles(fiche({ titre: "Maîtrisez Excel pour vos tableaux de bord" }))).toContain("bloquant:theme_exclu");
    expect(regles(fiche({ titre: "Développez votre posture de coaching" }))).toContain("bloquant:theme_exclu");
    expect(regles(fiche({ titre: "Pilotez la paie et les ressources humaines" }))).toContain("bloquant:theme_exclu");
  });

  it("exige un partenaire ou le site employeur pour un plateau technique, sauf en fabrication additive", () => {
    const plateau = { necessaire: true, mention: "" };
    expect(regles(fiche({ plateau_technique: plateau }))).toContain("bloquant:plateau_technique");
    expect(
      regles(fiche({ plateau_technique: { necessaire: true, mention: "Travaux pratiques réalisés via partenaire / site employeur." } })),
    ).toContain("attention:plateau_technique");
    expect(regles(fiche({ thematique: "FA", plateau_technique: plateau }))).not.toContain("bloquant:plateau_technique");
  });

  it("détecte un besoin de plateau dans le texte même si le modèle ne l'a pas signalé", () => {
    const programme = [{ titre: "Atelier", intro: "Soudage sur pièces réelles.", points: [] }];
    expect(regles(fiche({ programme }))).toContain("bloquant:plateau_technique");
  });

  it("reconnaît un titre à l'impératif", () => {
    expect(titreALImperatif("Pilotez vos projets industriels avec l’IA générative")).toBe(true);
    expect(titreALImperatif("Executive Bootcamp : concevez votre stratégie IA")).toBe(true);
    expect(titreALImperatif("Les fondamentaux du management de projets complexes")).toBe(false);
    expect(regles(fiche({ titre: "L’IA générative pour les chefs de projet" }))).toContain("attention:titre_imperatif");
  });
});

describe("durées et références", () => {
  it("affiche les durées comme le catalogue", () => {
    expect(libelleDuree(0.5)).toBe("½ journée");
    expect(libelleDuree(1)).toBe("1 jour");
    expect(libelleDuree(2)).toBe("2 jours consécutifs");
  });

  it("attribue la référence suivante par pas de 10", () => {
    expect(prochaineRef("IA", ["IA 100", "IA 200", "IA 300", "IA 310", "IA 420"])).toBe("IA 430");
    expect(prochaineRef("PROJ", ["PROJ 250", "IA 900"])).toBe("PROJ 260");
    expect(prochaineRef("DL", [])).toBe("DL 100");
  });
});

describe("prompt de conception", () => {
  const ctx = {
    thematiques: [
      { code: "PROJ", libelle: "Management de projets", famille: "MANAGEMENT" },
      { code: "IA", libelle: "Intelligence artificielle", famille: "NUMERIQUE" },
    ],
    formations: [
      { ref: "PROJ 210", titre: "Facilitez la prise de décision", duree_jours: 1, modalite: "Présentiel" },
      { ref: "IA 300", titre: "Exploitez pleinement l’IA générative", duree_jours: 0.5, modalite: "Distanciel" },
    ],
  };

  it("pose un seul point de cache, sur le dernier bloc, avec signature et catalogue", async () => {
    const blocs = await blocsSystemeConception(ctx);
    expect(blocs.filter((b) => b.cache_control)).toHaveLength(1);
    expect(blocs.at(-1)?.cache_control).toEqual({ type: "ephemeral" });
    const texte = blocs.map((b) => b.text).join("\n");
    expect(texte).toContain("Trois piliers pédagogiques");
    expect(texte).toContain("IA 300 | Exploitez pleinement");
    expect(texte).toContain("argent public");
  });

  it("produit un préfixe identique quel que soit l'ordre des données (cache stable)", async () => {
    const a = await blocsSystemeConception(ctx);
    const b = await blocsSystemeConception({
      thematiques: [...ctx.thematiques].reverse(),
      formations: [...ctx.formations].reverse(),
    });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("place l'idée et les contraintes dans le message utilisateur, hors cache", () => {
    const m = messageDemande({ idee: "IA générative pour chefs de projet industriels", duree_jours: 2, catalogue: "socle" });
    expect(m).toContain("<idee>\nIA générative pour chefs de projet industriels\n</idee>");
    expect(m).toContain("Durée imposée : 2 jour(s)");
  });
});

describe("export Word", () => {
  it("produit un .docx contenant la fiche et les mentions obligatoires", async () => {
    const mentions = {
      contact: "Nous contacter : 01 56 20 62 04 – executive-education@esme.fr",
      referente_handicap: "Aude Bosvieux",
      contact_handicap: "aude.bosvieux@esme.fr",
      nda: "11941432494",
      nda_mention: "Cet enregistrement ne vaut pas agrément de l'État",
    };
    const octets = await ficheVersDocx(FICHE_IA_300, "IA 300", mentions, "2026-08-10T09:00:00Z");
    const zip = await JSZip.loadAsync(octets);
    const corps = await zip.file("word/document.xml")!.async("string");
    const pied = Object.keys(zip.files).filter((n) => n.startsWith("word/footer"));
    const piedTexte = (await Promise.all(pied.map((n) => zip.file(n)!.async("string")))).join("");
    expect(corps).toContain("Exploitez pleinement l’IA générative grâce au prompt engineering");
    expect(corps).toContain(FICHE_IA_300.objectif_general);
    expect(corps).toContain("Les objectifs opérationnels visés :");
    // Modèle « Fiche Prog » IA 100X21 : colonne bleue, rubriques du recto et du verso, durée en heures, icônes, trame
    expect(corps).toContain("16418E");
    expect(corps).toContain("Réf : IA 300");
    for (const r of ["Public concerné", "Prérequis", "Durée", "Modalités", "Tarif", "Intervenants", "Objectifs pédagogiques", "Méthodes pédagogiques",
      "Notre signature pédagogique", "Modalités d’évaluation", "Accessibilité", "Modalités et délais d’accès", "Lieu", "Programme"]) {
      expect(corps).toContain(r);
    }
    expect(corps).toContain("½ journée (3,5 h)");
    expect(corps).toContain("executive-education@esme.fr");
    expect(corps).toContain("Aude Bosvieux – aude.bosvieux@esme.fr");
    expect(corps).toContain('behindDoc="1"');
    expect(Object.keys(zip.files).filter((n) => n.startsWith("word/media/")).length).toBeGreaterThanOrEqual(14);
    expect(piedTexte).toContain("Mise à jour : août 2026");
    expect(piedTexte).toContain("NDA 11941432494");
    expect(piedTexte).toContain("ne vaut pas agrément de l");
  });

  it("garde le .docx sur deux pages à cadres fixes et réduit le texte trop long", async () => {
    const mentions = {
      contact: "Nous contacter : 01 56 20 62 04 – executive-education@esme.fr",
      referente_handicap: "Aude Bosvieux",
      contact_handicap: "aude.bosvieux@esme.fr",
      nda: "11941432494",
      nda_mention: "Cet enregistrement ne vaut pas agrément de l'État",
    };
    const corpsDe = async (f: typeof FICHE_IA_300) =>
      (await JSZip.loadAsync(await ficheVersDocx(f, "IA 300", mentions))).file("word/document.xml")!.async("string");
    const court = await corpsDe(FICHE_IA_300);
    // Hauteurs exactes : le recto et le verso ne s'allongent jamais sur une page de plus
    expect(court.match(/w:hRule="exact"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(court).not.toContain('w:hRule="atLeast"');
    expect(court).toContain("<w:pageBreakBefore/>");
    const x3 = <T,>(l: T[]) => [...l, ...l, ...l];
    const long = await corpsDe({ ...FICHE_IA_300, objectifs: x3(FICHE_IA_300.objectifs), methodes: x3(FICHE_IA_300.methodes), programme: x3(FICHE_IA_300.programme) });
    const tailles = (xml: string) => new Set([...xml.matchAll(/<w:sz w:val="(\d+)"\/>/g)].map((m) => Number(m[1])));
    expect([...tailles(long)].some((t) => t < 18 && !tailles(court).has(t))).toBe(true);
  });

  it("nomme le fichier téléchargé de façon lisible", () => {
    const h = enTeteTelechargement("IA 300 - Exploitez l’IA : prompts", "pdf");
    expect(h).toContain('filename="IA 300 - Exploitez lIA prompts.pdf"');
    expect(h).toContain("filename*=UTF-8''IA%20300");
  });
});
