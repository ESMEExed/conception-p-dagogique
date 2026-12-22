"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Icone } from "@/components/icone";

type Message = { role: "user" | "assistant"; content: string; erreur?: boolean };
type Evenement = { t: "texte"; v: string } | { t: "outil"; v: string } | { t: "erreur"; v: string } | { t: "fin" };

const CLE_STOCKAGE = "forge-assistant";
const SUGGESTIONS = [
  "Que puis-je faire sur cette page ?",
  "Comment créer une nouvelle formation, de l’idée à la publication ?",
  "Comment générer le support de cours d’une formation ?",
  "Quelles formations en IA sont en brouillon ?",
];

/** Gras et liens Markdown d'une ligne, sans HTML injecté. */
function enLigne(texte: string): ReactNode[] {
  const morceaux: ReactNode[] = [];
  const motif = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let fin = 0;
  for (const m of texte.matchAll(motif)) {
    if (m.index > fin) morceaux.push(texte.slice(fin, m.index));
    if (m[1] !== undefined) morceaux.push(<strong key={m.index}>{m[1]}</strong>);
    else {
      const href = m[3];
      const interne = href.startsWith("/") && !href.startsWith("//");
      morceaux.push(
        interne ? <Link key={m.index} href={href} className="font-semibold text-bleu underline">{m[2]}</Link>
        : /^https?:\/\//.test(href) ? <a key={m.index} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-bleu underline">{m[2]}</a>
        : m[2],
      );
    }
    fin = m.index + m[0].length;
  }
  if (fin < texte.length) morceaux.push(texte.slice(fin));
  return morceaux;
}

/** Rendu Markdown minimal : paragraphes, titres, listes à puces ou numérotées. */
export function Rendu({ texte }: { texte: string }) {
  const blocs: ReactNode[] = [];
  let liste: { ordonnee: boolean; items: string[] } | null = null;
  const vider = () => {
    if (!liste) return;
    const Balise = liste.ordonnee ? "ol" : "ul";
    blocs.push(
      <Balise key={blocs.length} className={`my-1 space-y-0.5 pl-5 ${liste.ordonnee ? "list-decimal" : "list-disc"}`}>
        {liste.items.map((it, i) => <li key={i}>{enLigne(it)}</li>)}
      </Balise>,
    );
    liste = null;
  };
  for (const ligne of texte.split("\n")) {
    const puce = /^\s*[-*•]\s+(.*)$/.exec(ligne);
    const num = /^\s*\d+[.)]\s+(.*)$/.exec(ligne);
    if (puce || num) {
      const ordonnee = Boolean(num);
      if (liste && liste.ordonnee !== ordonnee) vider();
      liste ??= { ordonnee, items: [] };
      liste.items.push((puce ?? num)![1]);
      continue;
    }
    vider();
    const titre = /^#{1,4}\s+(.*)$/.exec(ligne);
    if (titre) blocs.push(<p key={blocs.length} className="mt-2 font-bold text-nuit">{enLigne(titre[1])}</p>);
    else if (ligne.trim()) blocs.push(<p key={blocs.length} className="my-1">{enLigne(ligne)}</p>);
  }
  vider();
  return <Fragment>{blocs}</Fragment>;
}

/** Assistant conversationnel : bouton flottant en bas à droite et panneau de discussion. */
export function Assistant({ iaPrete }: { iaPrete: boolean }) {
  const page = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [saisie, setSaisie] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [statut, setStatut] = useState("");
  const [charge, setCharge] = useState(false);
  const annulation = useRef<AbortController | null>(null);
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);

  // La conversation survit à la navigation et au rechargement de l'onglet
  useEffect(() => {
    try {
      const lu = JSON.parse(sessionStorage.getItem(CLE_STOCKAGE) ?? "[]");
      if (Array.isArray(lu)) setMessages(lu);
    } catch {}
    setCharge(true);
  }, []);
  useEffect(() => {
    // Rien n'est écrit avant la lecture, sinon la conversation vide écraserait la sauvegarde
    if (charge && !enCours) sessionStorage.setItem(CLE_STOCKAGE, JSON.stringify(messages));
  }, [messages, enCours, charge]);
  useEffect(() => {
    fil.current?.scrollTo({ top: fil.current.scrollHeight });
  }, [messages, statut, ouvert]);
  useEffect(() => {
    if (ouvert) champ.current?.focus();
  }, [ouvert]);

  async function envoyer(texte: string) {
    const question = texte.trim();
    if (!question || enCours) return;
    const historique = [...messages.filter((m) => !m.erreur), { role: "user" as const, content: question }];
    setMessages([...messages, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setSaisie("");
    setEnCours(true);
    setStatut("Réflexion…");
    const ajouter = (f: (m: Message) => Message) => setMessages((ms) => [...ms.slice(0, -1), f(ms.at(-1)!)]);
    const controleur = new AbortController();
    annulation.current = controleur;
    try {
      const rep = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: historique.map(({ role, content }) => ({ role, content })), page }),
        signal: controleur.signal,
      });
      if (!rep.ok || !rep.body) {
        const corps = await rep.json().catch(() => null);
        throw new Error(corps?.erreur ?? (rep.status === 401 ? "Session expirée : reconnectez-vous." : `Erreur ${rep.status}`));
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
          if (ev.t === "texte") {
            setStatut("");
            ajouter((m) => ({ ...m, content: m.content + ev.v }));
          } else if (ev.t === "outil") setStatut(ev.v);
          else if (ev.t === "erreur") ajouter((m) => ({ ...m, content: [m.content, ev.v].filter(Boolean).join("\n\n"), erreur: true }));
        }
      }
    } catch (e) {
      if (!controleur.signal.aborted) {
        ajouter((m) => ({ ...m, content: e instanceof Error ? e.message : "Erreur inattendue.", erreur: true }));
      }
    } finally {
      // Une réponse vide (arrêt immédiat) n'est pas gardée
      setMessages((ms) => (ms.at(-1)?.content ? ms : ms.slice(0, -1)));
      setEnCours(false);
      setStatut("");
      annulation.current = null;
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        aria-expanded={ouvert}
        aria-controls="panneau-assistant"
        title="Assistant ESME Forge"
        className="bouton-ia fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-white shadow-lg shadow-bleu/30 hover:-translate-y-0.5"
      >
        <Icone nom={ouvert ? "replier" : "etincelle"} className={`h-5 w-5 ${ouvert ? "-rotate-90" : ""}`} />
        {ouvert ? "Fermer" : "Assistant"}
      </button>

      {ouvert && (
        <section
          id="panneau-assistant"
          aria-label="Assistant ESME Forge"
          onKeyDown={(e) => e.key === "Escape" && setOuvert(false)}
          className="verre fixed bottom-24 right-6 z-50 flex h-[min(640px,calc(100vh-8rem))] w-[420px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-2xl"
        >
          <header className="flex items-center gap-3 border-b border-white/60 px-4 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-bleu/10 text-bleu"><Icone nom="etincelle" className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-nuit">Assistant Forge</h2>
              <p className="text-xs text-texte">Aide sur les process ESME et l’utilisation de la plateforme.</p>
            </div>
            {messages.length > 0 && !enCours && (
              <button type="button" onClick={() => setMessages([])} className="rounded-lg px-2 py-1 text-xs font-semibold text-bleu hover:bg-bleu/10">
                Nouvelle discussion
              </button>
            )}
          </header>

          <div ref={fil} className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
            {!iaPrete ? (
              <p className="rounded-xl bg-rose/40 p-3 text-framboise-fonce">La clé API Claude n’est pas configurée sur ce serveur : l’assistant est indisponible.</p>
            ) : messages.length === 0 ? (
              <div className="space-y-2">
                <p className="text-texte">Posez une question sur un process ESME, sur la façon d’utiliser la plateforme ou sur vos formations. Par exemple :</p>
                {SUGGESTIONS.map((s) => (
                  <button key={s} type="button" onClick={() => envoyer(s)} className="block w-full rounded-xl border border-white/80 bg-white/70 px-3 py-2 text-left text-nuit hover:border-bleu/40 hover:bg-white">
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
                      : "rounded-2xl rounded-bl-md bg-white/80 px-3 py-2 text-nuit"
                    }
                  >
                    {m.role === "user" ? m.content : <Rendu texte={m.content} />}
                  </div>
                </div>
              ))
            )}
            {statut && (
              <p className="flex items-center gap-2 text-xs text-texte">
                <span className="point-pulse h-2 w-2 rounded-full bg-bleu text-bleu" aria-hidden="true" />
                {statut}
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); envoyer(saisie); }}
            className="flex items-end gap-2 border-t border-white/60 p-3"
          >
            <textarea
              ref={champ}
              value={saisie}
              onChange={(e) => setSaisie(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); envoyer(saisie); }
              }}
              rows={2}
              maxLength={6000}
              disabled={!iaPrete}
              placeholder="Votre question…"
              aria-label="Votre question"
              className="min-h-[2.5rem] flex-1 resize-none rounded-xl border border-gris bg-white/80 px-3 py-2 text-sm"
            />
            {enCours ? (
              <button type="button" onClick={() => annulation.current?.abort()} className="rounded-xl bg-nuit px-4 py-2 text-sm font-bold text-white">
                Arrêter
              </button>
            ) : (
              <button type="submit" disabled={!iaPrete || !saisie.trim()} className="rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
                Envoyer
              </button>
            )}
          </form>
        </section>
      )}
    </>
  );
}
