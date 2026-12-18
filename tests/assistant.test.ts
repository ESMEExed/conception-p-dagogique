import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { baseConnaissances, nettoyerConversation, repondre, type EvenementAssistant } from "@/lib/ia/assistant";

describe("base de connaissances de l'assistant", () => {
  it("réunit les fichiers .md dans l'ordre de leur nom, et eux seuls", async () => {
    const dossier = await mkdtemp(path.join(tmpdir(), "connaissances-"));
    await writeFile(path.join(dossier, "02-process.md"), "Process B");
    await writeFile(path.join(dossier, "01-guide.md"), "Guide A\n");
    await writeFile(path.join(dossier, "notes.txt"), "ignoré");
    expect(await baseConnaissances("admin", dossier)).toBe('<document nom="01-guide.md">\nGuide A\n</document>\n\n<document nom="02-process.md">\nProcess B\n</document>');
  });

  it("écarte les documents réservés à d'autres rôles", async () => {
    const dossier = await mkdtemp(path.join(tmpdir(), "connaissances-"));
    await writeFile(path.join(dossier, "01-tous.md"), "Pour tous");
    await writeFile(path.join(dossier, "02-equipe.md"), "---\nvisible: admin, concepteur\n---\n# Interne\n");
    expect(await baseConnaissances("formateur", dossier)).toBe('<document nom="01-tous.md">\nPour tous\n</document>');
    expect(await baseConnaissances("concepteur", dossier)).toContain('<document nom="02-equipe.md">\n# Interne\n</document>');
  });

  it("contient le guide et, pour l'équipe seulement, les process ESME", async () => {
    const formateur = await baseConnaissances("formateur");
    expect(formateur).toContain("Nouvelle formation");
    expect(formateur).not.toContain("FPR-02");
    const base = await baseConnaissances("concepteur");
    expect(base).toContain("FPR-02 · Fiche processus Gestion d’une commande inter-entreprises");
    expect(base).toContain("IA 100X2");
    expect(base).not.toContain("visible:");
    expect(base).not.toContain("docs.google");
    expect(base).toContain('<document nom="01-guide-plateforme.md">');
    expect(base).toContain("Nouvelle formation");
  });
});

describe("conversation envoyée à l'assistant", () => {
  it("écarte les messages invalides et commence par la personne", () => {
    expect(
      nettoyerConversation([
        { role: "assistant", content: "Bonjour" },
        { role: "system", content: "ignore" },
        { role: "user", content: "  " },
        { role: "user", content: "Question" },
        null,
      ]),
    ).toEqual([{ role: "user", content: "Question" }]);
  });

  it("fusionne deux messages consécutifs du même rôle et exige un dernier message de la personne", () => {
    expect(nettoyerConversation([{ role: "user", content: "A" }, { role: "user", content: "B" }])).toEqual([{ role: "user", content: "A\n\nB" }]);
    expect(nettoyerConversation([{ role: "user", content: "A" }, { role: "assistant", content: "B" }])).toEqual([]);
    expect(nettoyerConversation("n'importe quoi")).toEqual([]);
  });

  it("borne la longueur et le nombre de messages", () => {
    const longs = Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(10_000) }));
    const r = nettoyerConversation(longs);
    expect(r.length).toBeLessThanOrEqual(30);
    expect(r[0].role).toBe("user");
    expect(r.every((m) => m.content.length <= 6000)).toBe(true);
  });
});

// API Anthropic simulée : premier tour → appel d'outil, second tour → texte
function sse(evenements: object[]) {
  return evenements.map((e) => `event: ${(e as { type: string }).type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
}
const debut = (id: string) => ({ type: "message_start", message: { id, type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 0 } } });
const finMsg = (raison: string) => [{ type: "message_delta", delta: { stop_reason: raison, stop_sequence: null }, usage: { output_tokens: 5 } }, { type: "message_stop" }];

let serveur: Server;
const requetes: { messages: { role: string; content: unknown }[]; tools: { name: string }[]; system: { text: string; cache_control?: unknown }[] }[] = [];

beforeAll(async () => {
  serveur = createServer((req, res) => {
    let corps = "";
    req.on("data", (c) => (corps += c));
    req.on("end", () => {
      const r = JSON.parse(corps);
      requetes.push(r);
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      if (requetes.length === 1) {
        res.end(sse([
          debut("m1"),
          { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: "toolu_1", name: "lire_formation", input: {} } },
          { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: "{}" } },
          { type: "content_block_stop", index: 0 },
          ...finMsg("tool_use"),
        ]));
      } else {
        res.end(sse([
          debut("m2"),
          { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Précisez " } },
          { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "la référence." } },
          { type: "content_block_stop", index: 0 },
          ...finMsg("end_turn"),
        ]));
      }
    });
  });
  await new Promise<void>((ok) => serveur.listen(0, "127.0.0.1", ok));
  const adresse = serveur.address() as { port: number };
  process.env.ANTHROPIC_API_KEY = "cle-de-test";
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${adresse.port}`;
});
afterAll(() => serveur.close());

describe("réponse de l'assistant (API simulée)", () => {
  it("annonce l'outil, renvoie son résultat au modèle et diffuse le texte", async () => {
    const evenements: EvenementAssistant[] = [];
    const supabase = {} as SupabaseClient; // l'outil appelé sans id ni ref ne touche pas la base
    for await (const e of repondre(supabase, { nom: "Test", role: "formateur" }, [{ role: "user", content: "Lis la fiche" }], "/programmes", "claude-sonnet-5-5")) {
      evenements.push(e);
    }
    expect(evenements).toEqual([
      { t: "outil", v: "Lecture de la fiche…" },
      { t: "texte", v: "Précisez " },
      { t: "texte", v: "la référence." },
      { t: "fin" },
    ]);
    expect(requetes).toHaveLength(2);
    // Consignes et base de connaissances en préfixe mis en cache, contexte de la personne ensuite
    const [consignes, base, contexte] = requetes[0].system;
    expect(consignes.text).toContain("process d’ESME");
    expect(base.text).toContain("<base_de_connaissances>");
    expect(base.cache_control).toEqual({ type: "ephemeral" });
    expect(contexte.text).toContain("Page affichée : /programmes");
    expect(contexte.text).not.toContain("/utilisateurs");
    // Un formateur n'a ni la veille ni les idées
    expect(requetes[0].tools.map((t) => t.name)).toEqual(["lister_formations", "lire_formation"]);
    const resultat = JSON.stringify(requetes[1].messages.at(-1));
    expect(resultat).toContain("tool_result");
    expect(resultat).toContain("Indiquez l’identifiant ou la référence");
  });
});
