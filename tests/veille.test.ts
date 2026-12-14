// Étape 6 : veille sourcée. Pas d'URL, pas de fait ; URL non consultée, fait écarté ;
// boucle de recherche (pause_turn, relance, refus) sur une API simulée.
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  datePlausible,
  filtrerTags,
  MOTIF_NON_CONSULTEE,
  MOTIF_SANS_URL,
  MOTIF_URL_INVALIDE,
  normaliserUrl,
  RESUME_SANS_SOURCE,
  traiterNoteGeneree,
  trierFaits,
  urlsConsultees,
  urlValide,
  verifierSaisieNote,
  type NoteGeneree,
} from "@/lib/veille/regles";
import { autoriseCron } from "@/lib/veille/cron";
import { blocsSystemeVeille, messageVeille } from "@/lib/ia/prompts";

const appels: { messages: unknown[]; tools: { name: string; type?: string }[] }[] = [];
let reponses: unknown[] = [];
vi.mock("@/lib/ia/client", async (original) => ({
  ...(await original<typeof import("@/lib/ia/client")>()),
  clientIA: () => ({
    beta: {
      messages: {
        stream: (params: { messages: unknown[]; tools: { name: string }[] }) => {
          appels.push({ messages: structuredClone(params.messages), tools: params.tools });
          const r = reponses.shift();
          return { finalMessage: async () => r };
        },
      },
    },
  }),
}));
const { rechercherVeille, OUTIL_NOTE } = await import("@/lib/ia/rechercher-veille");

const A = "https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000001";
const B = "https://eur-lex.europa.eu/eli/reg/2024/1689/oj";
const C = "https://www.francecompetences.fr/fiche/rs1234/";

const usage = { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, server_tool_use: { web_search_requests: 1, web_fetch_requests: 0 } };
const msg = (stop_reason: string, content: unknown[]) => ({ model: "claude-sonnet-5-5", stop_reason, content, usage });
const recherche = (urls: string[]) => [
  { type: "server_tool_use", id: "srv1", name: "web_search", input: { query: "formation" } },
  { type: "web_search_tool_result", tool_use_id: "srv1", content: urls.map((url) => ({ type: "web_search_result", url, title: "t", encrypted_content: "x", page_age: null })) },
];
const lecture = (url: string) => [
  { type: "server_tool_use", id: "srv2", name: "web_fetch", input: { url } },
  { type: "web_fetch_tool_result", tool_use_id: "srv2", content: { type: "web_fetch_result", url, retrieved_at: null, content: { type: "document", source: { type: "text", media_type: "text/plain", data: "…" } } } },
];
const note = (faits: NoteGeneree["faits"], autre: Partial<NoteGeneree & { aucune_source: boolean }> = {}) => ({
  titre: "Certification RS : nouvelles fiches",
  resume: "Résumé sourcé.",
  date_publication: "2026-11-30",
  thematique: "IA",
  aucune_source: false,
  faits,
  tags_enjeux: ["IA et transformation numérique"],
  tags_secteurs: ["Industrie"],
  tags_metiers: ["chef de projet"],
  tags_dispositifs: ["inter"],
  ...autre,
});
const appelNote = (input: unknown) => ({ type: "tool_use", id: "tu1", name: OUTIL_NOTE, input });
const fait = (texte: string, url: string) => ({ texte, url, titre_source: "Source", extrait_cite: "extrait" });

describe("règle « pas d'URL, pas de fait »", () => {
  it("rejette un fait sans URL avec son motif", () => {
    const { retenus, rejetes } = trierFaits([{ texte: "Le marché croît de 12 %." }, { texte: "Décret publié.", url: A }]);
    expect(retenus).toHaveLength(1);
    expect(retenus[0]).toMatchObject({ fait: "Décret publié.", url: A });
    expect(rejetes).toEqual([{ texte: "Le marché croît de 12 %.", url: null, motif: MOTIF_SANS_URL }]);
  });

  it.each(["ftp://exemple.fr/x", "javascript:alert(1)", "www.sans-protocole.fr", "https://localhost/x", "pas une url"])(
    "rejette une URL invalide : %s",
    (url) => {
      expect(urlValide(url)).toBeNull();
      expect(trierFaits([{ texte: "Fait", url }]).rejetes[0].motif).toBe(MOTIF_URL_INVALIDE);
    },
  );

  it("rejette un fait dont l'URL n'a pas été consultée pendant la recherche", () => {
    const consultees = new Set([normaliserUrl(A)]);
    const { retenus, rejetes } = trierFaits([fait("Vrai", `${A}#section`), fait("Inventé", "https://exemple-invente.fr/page")], consultees);
    expect(retenus.map((r) => r.fait)).toEqual(["Vrai"]);
    expect(rejetes[0]).toMatchObject({ texte: "Inventé", motif: MOTIF_NON_CONSULTEE });
  });

  it("normalise les URL (www, fragment, barre finale, paramètres de suivi)", () => {
    expect(normaliserUrl("https://www.exemple.fr/a/?utm_source=x#ancre")).toBe(normaliserUrl("http://exemple.fr/a"));
    expect(normaliserUrl("https://exemple.fr/a?id=2")).not.toBe(normaliserUrl("https://exemple.fr/a?id=3"));
  });

  it("dédoublonne et retire « argent public »", () => {
    const { retenus } = trierFaits([fait("Même fait.", A), fait("Même fait.", `${A}/`), fait("Financé par l’argent public. Ouvert en 2027.", B)]);
    expect(retenus.map((r) => r.fait)).toEqual(["Même fait.", "Ouvert en 2027."]);
  });
});

describe("URL consultées", () => {
  it("relève les résultats de recherche, les pages lues et les citations, pas les erreurs", () => {
    const blocs = [
      ...recherche([A, B]),
      ...lecture(C),
      { type: "web_fetch_tool_result", tool_use_id: "x", content: { type: "web_fetch_tool_result_error", error_code: "url_not_accessible" } },
      { type: "text", text: "…", citations: [{ type: "web_search_result_location", url: "https://cite.fr/p", cited_text: "c" }] },
    ];
    const u = urlsConsultees(blocs);
    expect([...u].sort()).toEqual([A, B, C, "https://cite.fr/p"].map(normaliserUrl).sort());
  });
});

describe("post-traitement d'une note générée", () => {
  const ctx = { consultees: new Set([A, B].map(normaliserUrl)), thematiques: ["IA", "CYB"], aujourdHui: new Date("2026-12-14") };

  it("garde les faits vérifiables, filtre les tags et la thématique", () => {
    const t = traiterNoteGeneree("reglementaire", { ...note([fait("Un", A), { texte: "Sans URL", url: "" }]), thematique: "XYZ", tags_enjeux: ["IA et transformation numérique", "Inventé"], tags_dispositifs: ["inter", "cpf"] }, ctx);
    expect(t.sources).toHaveLength(1);
    expect(t.rejetes).toHaveLength(1);
    expect(t.note).toMatchObject({ flux: "reglementaire", aucune_source: false, thematique: null, tags_enjeux: ["IA et transformation numérique"], tags_dispositifs: ["inter"] });
  });

  it("sans fait vérifiable, la note dit qu'aucune source n'a été trouvée (rien n'est inventé)", () => {
    const t = traiterNoteGeneree("metiers", note([fait("Inventé", "https://ailleurs.fr/x")], { resume: "Résumé que le modèle aurait écrit." }), ctx);
    expect(t.note.aucune_source).toBe(true);
    expect(t.note.resume).toBe(RESUME_SANS_SOURCE);
    expect(t.note.titre).toContain("aucune source vérifiable");
    expect(t.sources).toEqual([]);
    expect(t.rejetes).toHaveLength(1);
  });

  it("refuse une date future ou mal formée", () => {
    expect(datePlausible("2026-12-01", new Date("2026-12-14"))).toBe("2026-12-01");
    expect(datePlausible("2027-06-01", new Date("2026-12-14"))).toBeNull();
    expect(datePlausible("01/12/2026", new Date("2026-12-14"))).toBeNull();
  });

  it("nettoie les métiers", () => {
    expect(filtrerTags({ tags_metiers: ["Chef de projet", "chef de projet", "  x ", "Responsable   maintenance"] }).tags_metiers).toEqual(["chef de projet", "responsable maintenance"]);
  });
});

describe("saisie manuelle", () => {
  const base = { flux: "sectorielle", titre: "Plan de filière hydrogène", resume: "Résumé." };

  it("refuse la note si un fait n'a pas d'URL, avec un message visible", () => {
    const r = verifierSaisieNote({ ...base, faits: [{ texte: "Fait sourcé", url: A }, { texte: "Fait sans source", url: "" }] });
    expect(r.erreurs).toEqual([`Fait n° 2 : ${MOTIF_SANS_URL}`]);
    expect(r.sources).toEqual([]);
  });

  it("refuse une note sans aucun fait, une URL invalide ou un flux manquant", () => {
    expect(verifierSaisieNote({ ...base, faits: [] }).erreurs).toContain("Ajoutez au moins un fait accompagné de son URL.");
    expect(verifierSaisieNote({ ...base, faits: [{ texte: "x", url: "exemple.fr" }] }).erreurs).toEqual([`Fait n° 1 : ${MOTIF_URL_INVALIDE}`]);
    expect(verifierSaisieNote({ ...base, flux: "", faits: [{ texte: "x", url: A }] }).erreurs).toEqual(["Choisissez le flux de veille."]);
  });

  it("accepte une note dont chaque fait a son URL (lignes vides ignorées)", () => {
    const r = verifierSaisieNote({ ...base, faits: [{ texte: "Fait", url: A }, { texte: "", url: "" }] });
    expect(r.erreurs).toEqual([]);
    expect(r.sources).toHaveLength(1);
  });
});

describe("prompt de veille", () => {
  const ctx = { thematiques: [{ code: "IA", libelle: "Intelligence artificielle", famille: "NUM" }], formations: [{ ref: "IA 300", titre: "Exploitez l’IA", duree_jours: 2, modalite: "Présentiel" }] };

  it("met en cache règles et référentiels, la date reste hors du préfixe", () => {
    const blocs = blocsSystemeVeille(ctx, { enjeux: ["E"], secteurs: ["S"], dispositifs: ["inter"] });
    expect(blocs.at(-1)?.cache_control).toEqual({ type: "ephemeral" });
    expect(blocs.map((b) => b.text).join("")).not.toMatch(/\d{1,2} (janvier|décembre)/);
    expect(blocs[0].text).toContain("PAS D’URL, PAS DE FAIT");
    expect(messageVeille({ libelle: "Métiers", consigne: "c", date: "14 décembre 2026", faitsMax: 8 })).toContain("14 décembre 2026");
  });
});

describe("boucle de recherche web (API simulée)", () => {
  const ctx = { thematiques: [], formations: [] };
  const options = { modele: "claude-sonnet-5-5", faitsMax: 8, date: "14 décembre 2026" };
  beforeEach(() => {
    appels.length = 0;
    reponses = [];
  });

  it("déclare web_search, web_fetch et l'outil de note ; reprend après pause_turn", async () => {
    reponses = [
      msg("pause_turn", recherche([A, B])),
      msg("tool_use", [...lecture(C), appelNote(note([fait("Un", A), fait("Deux", C), { texte: "Sans URL", url: "", titre_source: "", extrait_cite: "" }, fait("Inventé", "https://invente.fr/x")]))]),
    ];
    const r = await rechercherVeille("reglementaire", ctx, options);
    expect(appels).toHaveLength(2);
    expect(appels[0].tools.map((t) => t.type ?? t.name)).toEqual(["web_search_20260318", "web_fetch_20260318", OUTIL_NOTE]);
    // Le tour mis en pause est renvoyé tel quel
    expect(appels[1].messages).toHaveLength(2);
    expect(appels[1].messages[1]).toMatchObject({ role: "assistant", content: recherche([A, B]) });
    expect(r.usage).toMatchObject({ entree: 200, recherches: 2 });

    const t = traiterNoteGeneree("reglementaire", r.sortie, { consultees: r.consultees, thematiques: ["IA"] });
    expect(t.sources.map((s) => s.url)).toEqual([A, C]);
    expect(t.rejetes.map((x) => x.motif)).toEqual([MOTIF_SANS_URL, MOTIF_NON_CONSULTEE]);
  });

  it("relance le modèle s'il termine sans enregistrer de note", async () => {
    reponses = [msg("end_turn", [{ type: "text", text: "Je n’ai rien trouvé." }]), msg("tool_use", [appelNote(note([], { aucune_source: true }))])];
    const r = await rechercherVeille("metiers", ctx, options);
    expect(appels).toHaveLength(2);
    expect(appels[1].messages.at(-1)).toMatchObject({ role: "user" });
    expect(r.sortie.aucune_source).toBe(true);
  });

  it("renvoie une erreur d'outil si l'entrée est invalide, puis accepte la correction", async () => {
    reponses = [msg("tool_use", [appelNote({ titre: "incomplet" })]), msg("tool_use", [appelNote(note([fait("Un", A)]))])];
    await rechercherVeille("pedagogique", ctx, options);
    expect(appels[1].messages.at(-1)).toMatchObject({ role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", is_error: true }] });
  });

  it("signale un refus du modèle", async () => {
    reponses = [msg("refusal", [])];
    await expect(rechercherVeille("sectorielle", ctx, options)).rejects.toThrow("décliné");
  });
});

describe("route planifiée", () => {
  const secret = "un-secret-de-test-assez-long";
  it("n'accepte que le bon secret, et jamais un secret vide ou trop court", () => {
    expect(autoriseCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(autoriseCron(`Bearer ${secret}x`, secret)).toBe(false);
    expect(autoriseCron(null, secret)).toBe(false);
    expect(autoriseCron("Bearer ", "")).toBe(false);
    expect(autoriseCron("Bearer court", "court")).toBe(false);
  });
});
