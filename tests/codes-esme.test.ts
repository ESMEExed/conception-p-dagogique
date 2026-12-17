import { describe, expect, it } from "vitest";
import {
  codeBaseProche, dureeTableau, intituleCourt, libelleClient, ligneTableauTexte, lireCodeEsme, nomFichierEsme, normaliserCodeBase, prochainCodeEsme,
} from "@/lib/fiche/codes-esme";

describe("codification ESME (process d'enregistrement Inter / Intra)", () => {
  it("lit un code : code de base + X + numéro, toujours un numéro", () => {
    expect(lireCodeEsme("IA 100X2")).toEqual({ base: "IA 100", numero: 2 });
    expect(lireCodeEsme("CYB 100X12")).toEqual({ base: "CYB 100", numero: 12 });
    expect(lireCodeEsme("IA 100X")).toBeNull();
    expect(lireCodeEsme("IA 300")).toBeNull();
    expect(lireCodeEsme("IA 100X0")).toBeNull();
  });

  it("normalise un code de base", () => {
    expect(normaliserCodeBase("ia100")).toBe("IA 100");
    expect(normaliserCodeBase("Réf. : cyb-110")).toBe("CYB 110");
    expect(normaliserCodeBase("IA 100X2")).toBeNull();
    expect(normaliserCodeBase("")).toBeNull();
  });

  it("prochain numéro : plus grand numéro de la base + 1, tous clients confondus", () => {
    expect(prochainCodeEsme("IA 100", [])).toBe("IA 100X1");
    expect(prochainCodeEsme("IA 100", ["IA 100X1", "IA 100X3", "IA 300X9", "IA 100"])).toBe("IA 100X4");
    // Pas de réutilisation d'un trou : on part du plus grand
    expect(prochainCodeEsme("IA 100", ["IA 100X2"])).toBe("IA 100X3");
  });

  it("propose la formation du catalogue la plus proche, dans la thématique", () => {
    const catalogue = [
      { ref: "IA 100", titre: "Comprendre l'IA générative et ses usages", thematique: "IA" },
      { ref: "IA 300", titre: "Maîtriser l'ingénierie du prompt", thematique: "IA" },
      { ref: "CYB 100", titre: "Piloter la cybersécurité", thematique: "CYB" },
    ];
    expect(codeBaseProche("Ingénierie du prompt pour chefs de projet", "IA", catalogue)).toBe("IA 300");
    expect(codeBaseProche("Sujet sans rapport", "IA", catalogue)).toBe("IA 100");
    expect(codeBaseProche("Gestion de crise cyber", "CYB", catalogue)).toBe("CYB 100");
    expect(codeBaseProche("Peu importe", "PROJ", catalogue)).toBe("PROJ 100");
  });

  it("nomme le fichier selon la convention Inter ou Intra", () => {
    const base = { ref: "IA 100X2", titre: "Initiation à l’IA générative pour les professionnels", client: "Formapelec", date: "2026-12-17" };
    expect(nomFichierEsme({ ...base, type: "inter" })).toBe("IA 100X2 - Initiation à l’IA générative - FORMAPELEC Inter - 2026-12-17");
    expect(nomFichierEsme({ ...base, type: "intra" })).toMatch(/ - FORMAPELEC Intra - 2026-12-17$/);
    expect(nomFichierEsme({ ...base, client: "", type: "inter" })).toBeNull();
    expect(nomFichierEsme({ ...base, ref: "IA 300", type: "inter" })).toBeNull();
    expect(intituleCourt("Piloter un projet d’intelligence artificielle générative dans une PME industrielle", 50).length).toBeLessThanOrEqual(50);
  });

  it("prépare la ligne du Tableau de suivi des références", () => {
    expect(libelleClient("formapelec", "inter")).toBe("FORMAPELEC (Inter)");
    expect(libelleClient("formapelec", "intra")).toBe("FORMAPELEC");
    expect(dureeTableau(0.5)).toBe("½ j");
    expect(dureeTableau(1)).toBe("1 j");
    const ligne = ligneTableauTexte({
      code: "IA 100X2", domaine: "Numérique", duree: "1 j", intitule: "Initiation", formateur: "OGER",
      client: "FORMAPELEC (Inter)", codeClient: "IA 100", parcours: "Inter FORMAPELEC – 1/3", date: "17/12/2026", observation: "",
    });
    expect(ligne.split("\t")).toEqual(["IA 100X2", "SPECIFIQUE", "Numérique", "1 j", "Initiation", "OGER", "FORMAPELEC (Inter)", "IA 100", "Inter FORMAPELEC – 1/3", "17/12/2026", ""]);
  });
});
