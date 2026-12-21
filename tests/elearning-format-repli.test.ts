import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/ia/prompts", () => ({ signaturePedagogique: async () => "signature" }));
vi.mock("@/lib/elearning/prompts", async (orig) => ({
  ...(await orig<object>()),
  contexteStoryboard: () => "contexte",
  contexteSimple: () => "contexte",
  blocScenario: () => "scénario",
}));
const appels: string[][] = [];
vi.mock("@/lib/ia/client", () => {
  class ErreurIA extends Error { constructor(m: string, public code?: string) { super(m); } }
  return {
    ErreurIA,
    optionsRepli: () => ({}),
    clientIA: () => ({
      beta: { messages: { stream: (req: { output_config: { format: { schema: unknown } } }) => {
        const texte = JSON.stringify(req.output_config.format.schema);
        const formes = [...texte.matchAll(/"const":"([a-z]+)"/g)].map((m) => m[1]);
        appels.push(formes);
        return { finalMessage: async () => {
          if (formes.length > 1) throw new Error("400 The compiled grammar is too large, which would cause performance issues.");
          const ordre = formes[0] === "information" ? 1 : 2;
          const activite = formes[0] === "information"
            ? { genre: "information", points_cles: ["a"], a_retenir: "b" }
            : { genre: "trous", texte: "Le [mot] manque.", explication: "x" };
          return { stop_reason: "end_turn", model: "modele", parsed_output: { ecrans: [{ ordre, activite }] } };
        } };
      } } },
    }),
  };
});

describe("production des activités : repli si le format est jugé trop gros", () => {
  it("redécoupe le lot forme par forme au lieu d'échouer", async () => {
    const { genererActivitesModule, formatTropGros } = await import("@/lib/elearning/ia");
    expect(formatTropGros(new Error("400 The compiled grammar is too large"))).toBe(true);
    expect(formatTropGros(new Error("autre"))).toBe(false);
    const ecran = (ordre: number, g: string) => ({ ordre, titre: "t", mouvement: "m", intention: "i", type_activite: g, genres: [g], contenu: "c", reponses: "", evaluation: "", branchements: "", medias: "" });
    const s = { titre: "T", objectifs: [], fiche: {}, deroule: {}, cadrage: {}, lignes: [], bilan: [] } as never;
    const r = await genererActivitesModule(s, { modules: [{ titre: "M1" }] } as never, 1, [ecran(1, "information"), ecran(2, "trous")], "modele");
    expect(appels).toEqual([["information", "trous"], ["information"], ["trous"]]);
    expect(r.activites.map((a) => a.ordre)).toEqual([1, 2]);
  });
});
