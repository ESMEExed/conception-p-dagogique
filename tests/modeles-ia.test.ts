import { describe, expect, it } from "vitest";
import { BETA_REPLI, optionsRepli, repliDisponible } from "@/lib/ia/client";

describe("repli côté serveur selon le modèle", () => {
  it("est demandé pour Opus et Sonnet", () => {
    for (const m of ["claude-opus-5-5", "claude-sonnet-5-5"]) {
      expect(repliDisponible(m)).toBe(true);
      expect(optionsRepli(m)).toEqual({ betas: [BETA_REPLI], fallbacks: "default" });
    }
  });

  it("n'est pas envoyé à Haiku, qui ne le prend pas", () => {
    expect(repliDisponible("claude-haiku-5-5")).toBe(false);
    expect(optionsRepli("claude-haiku-5-5")).toEqual({});
  });
});
