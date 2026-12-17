import { describe, expect, it } from "vitest";
import { correspondEtat, estEtatFormation } from "@/lib/etat-formation";

describe("filtre en conception / publiées", () => {
  it("en conception : tout ce qui n'est pas publié", () => {
    for (const s of ["brouillon", "revue_formateur", "valide_pedagogie"]) {
      expect(correspondEtat(s, "conception")).toBe(true);
      expect(correspondEtat(s, "publiee")).toBe(false);
    }
    expect(correspondEtat("publie", "conception")).toBe(false);
    expect(correspondEtat("publie", "publiee")).toBe(true);
    expect(correspondEtat("brouillon", "")).toBe(true);
  });
  it("une valeur inconnue dans l'adresse est ignorée", () => {
    expect(estEtatFormation("publiee")).toBe(true);
    expect(estEtatFormation("n'importe quoi")).toBe(false);
  });
});
