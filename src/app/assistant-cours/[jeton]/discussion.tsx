"use client";
import { useEffect, useRef, useState } from "react";
import { Rendu } from "@/components/assistant";

type Message = { role: "user" | "assistant"; content: string; erreur?: boolean };
type Evenement = { t: "texte"; v: string } | { t: "outil"; v: string } | { t: "erreur"; v: string } | { t: "fin" };

const SUGGESTIONS = [
  "Faites-moi un récapitulatif des points clés de la formation.",
  "Posez-moi 3 questions pour vérifier ce que j’ai retenu.",
  "Réexpliquez-moi simplement la notion la plus importante du premier module.",
];
const MAX = 2000;

/** Discussion de l'apprenant avec l'assistant de cours ; rien n'est gardé après la fermeture de l'onglet. */
export function DiscussionApprenant({ jeton, titre, iaPrete }: { jeton: string; titre: string; iaPrete: boolean }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [enCours, setEnCours] = useState(false);
  const annulation = useRef<AbortController | null>(null);
  const fil = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fil.current?.scrollTo({ top: fil.current.scrollHeight });
  }, [messages]);

  async function envoyer(texte: string) {
    const question = texte.trim().slice(0, MAX);
    if (!question || enCours) return;
    const historique = [...messages.filter((m) => !m.erreur), { role: "user" as const, content: question }];
    setMessages([...messages, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setSaisie("");
    setEnCours(true);
    const ajouter = (f: (m: Message) => Message) => setMessages((ms) => [...ms.slice(0, -1), f(ms.at(-1)!)]);
    const controleur = new AbortController();
    annulation.current = controleur;
    try {
      const rep = await fetch(`/api/assistant-apprenant/${jeton}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historique.map(({ role, content }) => ({ role, content })) }),
        signal: controleur.signal,
      });
      if (!rep.ok || !rep.body) {
        const corps = await rep.json().catch(() => null);
        throw new Error(corps?.erreur ?? `Erreur ${rep.status}`);
      }
      const lecteur = rep.body.pipeThrough(new TextDecoderStream()).getReader();
      let tampon = "";
      for (;;) {
        const { value, done } = await lecteur.read();
        if (done) break;
        tampon += value;
        const lignes = tampon.split("\n");
        tampon = lignes.pop() ?? "";
        for (const l of lignes) {
          if (!l.trim()) continue;
          const ev = JSON.parse(l) as Evenement;
          if (ev.t === "texte") ajouter((m) => ({ ...m, content: m.content + ev.v }));
          else if (ev.t === "erreur") ajouter((m) => ({ ...m, content: [m.content, ev.v].filter(Boolean).join("\n\n"), erreur: true }));
        }
      }
    } catch (e) {
      if (!controleur.signal.aborted) ajouter((m) => ({ ...m, content: e instanceof Error ? e.message : "Erreur inattendue.", erreur: true }));
    } finally {
      setMessages((ms) => (ms.at(-1)?.content ? ms : ms.slice(0, -1)));
      setEnCours(false);
      annulation.current = null;
    }
  }

  return (
    <section aria-label={`Assistant de la formation ${titre}`} className="mt-6 flex min-h-[60vh] flex-1 flex-col overflow-hidden rounded-2xl bg-white shadow-sm">
      <div ref={fil} className="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
        {!iaPrete ? (
          <p className="rounded-xl bg-rose/40 p-3 text-framboise-fonce">L’assistant est momentanément indisponible.</p>
        ) : messages.length === 0 ? (
          <div className="space-y-2">
            <p className="text-texte">Posez une question sur le contenu de la formation : une notion à revoir, un exemple, une méthode. L’assistant répond uniquement à partir du cours. Par exemple :</p>
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => envoyer(s)} className="block w-full rounded-xl border border-gris bg-creme px-3 py-2 text-left text-nuit hover:border-bleu/40">
                {s}
              </button>
            ))}
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              <div
                className={
                  m.role === "user" ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-bleu px-3 py-2 text-white"
                  : m.erreur ? "rounded-2xl bg-rose/40 px-3 py-2 text-framboise-fonce"
                  : "rounded-2xl rounded-bl-md bg-creme px-3 py-2 text-nuit"
                }
              >
                {m.role === "user" ? m.content : m.content ? <Rendu texte={m.content} /> : <span className="text-texte">Réflexion…</span>}
              </div>
            </div>
          ))
        )}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); envoyer(saisie); }} className="flex items-end gap-2 border-t border-gris p-3">
        <textarea
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer(saisie); }
          }}
          rows={2}
          maxLength={MAX}
          disabled={!iaPrete}
          placeholder="Votre question sur le cours…"
          aria-label="Votre question sur le cours"
          className="min-h-[2.5rem] flex-1 resize-none rounded-xl border border-gris px-3 py-2 text-sm"
        />
        {enCours ? (
          <button type="button" onClick={() => annulation.current?.abort()} className="rounded-xl bg-nuit px-4 py-2 text-sm font-bold text-white">Arrêter</button>
        ) : (
          <button type="submit" disabled={!iaPrete || !saisie.trim()} className="rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Envoyer</button>
        )}
      </form>
    </section>
  );
}
