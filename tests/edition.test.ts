import { describe, expect, it } from "vitest";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { SECTIONS } from "@/lib/fiche/schema";
import { depuisTexte, differences, ErreurSection, validerSection, versTexte } from "@/lib/fiche/texte";

describe("représentation texte des sections", () => {
  it("fait l'aller-retour sans perte sur toutes les sections de la fiche IA 300", () => {
    for (const type of SECTIONS) {
      // Rubriques facultatives absentes de la fiche IA 300 : relues vides
      const attendu = FICHE_IA_300[type] ?? (type === "suite_parcours" ? [] : "");
      expect(depuisTexte(type, versTexte(type, FICHE_IA_300[type])), type).toEqual(attendu);
    }
  });

  it("fait l'aller-retour sur les rubriques du modèle IA 100X21", () => {
    const valeurs = {
      proposition: "« Cap IA » : des usages utiles. Un parcours progressif.",
      intervenants: "Formateur expert de l’IA générative, ESME Executive Education.",
      suite_parcours: ["IA 310 : Automatiser ses tâches", "IA 420 : Créer une assistance IA"],
    } as const;
    for (const [type, v] of Object.entries(valeurs) as [keyof typeof valeurs, (typeof valeurs)[keyof typeof valeurs]][]) {
      expect(depuisTexte(type, versTexte(type, v as never)), type).toEqual(v);
    }
  });

  it("écrit le programme en séquences lisibles", () => {
    const texte = versTexte("programme", FICHE_IA_300.programme);
    expect(texte).toContain("## La méthode R·C·T·F·C·E\nConstruction guidée");
    expect(texte).toContain("- Le prompt réflexe : ce que la plupart des gens écrivent spontanément, et ses limites.");
  });

  it("lit un programme saisi à la main, puces et libellés compris", () => {
    const v = depuisTexte(
      "programme",
      "## Cadrer le projet\nPoser les enjeux.\nSur deux lignes.\n• Atelier : cartographie des risques\n- Restitution collective\n\n## Piloter\n* Tableau de bord : indicateurs clés",
    );
    expect(v).toEqual([
      {
        titre: "Cadrer le projet",
        intro: "Poser les enjeux. Sur deux lignes.",
        points: [
          { label: "Atelier", texte: "cartographie des risques" },
          { label: "", texte: "Restitution collective" },
        ],
      },
      { titre: "Piloter", intro: "", points: [{ label: "Tableau de bord", texte: "indicateurs clés" }] },
    ]);
  });

  it("refuse un programme qui ne commence pas par un titre de séquence", () => {
    expect(() => depuisTexte("programme", "Introduction sans titre")).toThrow(ErreurSection);
  });

  it("lit les listes une ligne par élément, en ignorant puces et lignes vides", () => {
    expect(depuisTexte("objectifs", "- Analyser un besoin.\n\n• Concevoir une solution.\n")).toEqual([
      "Analyser un besoin.",
      "Concevoir une solution.",
    ]);
  });

  it("lit le plateau technique (oui / non puis mention)", () => {
    expect(depuisTexte("plateau_technique", "oui\nvia partenaire / site employeur")).toEqual({
      necessaire: true,
      mention: "via partenaire / site employeur",
    });
    expect(depuisTexte("plateau_technique", "")).toEqual({ necessaire: false, mention: "" });
  });

  it("refuse une section obligatoire vide", () => {
    expect(validerSection("objectifs", [])).toMatch(/ne peut pas être vide/);
    expect(validerSection("public_cible", "")).toMatch(/ne peut pas être vide/);
    expect(validerSection("note_conception", "")).toBeNull();
    expect(validerSection("objectifs", ["Analyser."])).toBeNull();
  });
});

describe("différences mot à mot", () => {
  it("isole les mots ajoutés et retirés", () => {
    const d = differences("Piloter un projet industriel", "Piloter un projet industriel complexe");
    expect(d.filter((m) => m.type === "ajout").map((m) => m.texte.trim())).toEqual(["complexe"]);
    expect(d.some((m) => m.type === "retrait")).toBe(false);
  });

  it("reconstitue les deux textes", () => {
    const avant = "Comprendre le fonctionnement d’un modèle.";
    const apres = "Expliquer simplement le fonctionnement d’un modèle de langage.";
    const d = differences(avant, apres);
    expect(d.filter((m) => m.type !== "ajout").map((m) => m.texte).join("")).toBe(avant);
    expect(d.filter((m) => m.type !== "retrait").map((m) => m.texte).join("")).toBe(apres);
  });
});
