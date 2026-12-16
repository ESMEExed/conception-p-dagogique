"use client";
import { useCallback, useEffect, useState } from "react";
import type { DiapoEcran } from "@/lib/livrables/diapos-ecran";

function Diapositive({ d }: { d: DiapoEcran }) {
  if (d.genre === "couverture" || d.genre === "cloture" || d.genre === "intercalaire") {
    return (
      <div className="relative flex h-full flex-col justify-center overflow-hidden bg-gradient-to-br from-nuit via-bleu to-prune p-[6%] text-white">
        <div className="absolute -right-[10%] -top-[20%] h-[70%] w-[45%] rounded-full bg-framboise/40 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-[25%] left-[20%] h-[60%] w-[40%] rounded-full bg-bleu/60 blur-3xl" aria-hidden="true" />
        <p className="relative text-[clamp(.7rem,1.6vw,1rem)] font-bold uppercase tracking-[.2em] text-rose">{d.surtitre}</p>
        <h3 className="relative mt-3 max-w-[85%] text-[clamp(1.2rem,3.6vw,2.6rem)] font-extrabold leading-tight">{d.titre}</h3>
        {d.genre === "intercalaire" && d.points?.length ? (
          <ul className="relative mt-5 space-y-1 text-[clamp(.7rem,1.5vw,1rem)] text-white/85">
            {d.points.map((p) => <li key={p}>→ {p}</li>)}
          </ul>
        ) : null}
        <span className="absolute bottom-[6%] left-[6%] h-1 w-24 rounded-full bg-framboise" aria-hidden="true" />
      </div>
    );
  }
  const deuxColonnes = d.type === "comparaison" && (d.colonne_droite?.length ?? 0) > 0;
  return (
    <div className="flex h-full flex-col bg-white p-[5%] text-nuit">
      {d.surtitre && <p className="text-[clamp(.6rem,1.3vw,.85rem)] font-bold uppercase tracking-[.18em] text-framboise-fonce">{d.surtitre}</p>}
      <h3 className="mt-1 text-[clamp(1rem,2.6vw,1.9rem)] font-extrabold leading-tight text-bleu">{d.titre}</h3>
      <span className="mt-2 h-1 w-16 rounded-full bg-framboise" aria-hidden="true" />
      <div className={`mt-[3%] min-h-0 flex-1 overflow-hidden ${deuxColonnes ? "grid grid-cols-2 gap-[4%]" : ""}`}>
        {[d.points ?? [], ...(deuxColonnes ? [d.colonne_droite!] : [])].map((liste, i) => (
          <div key={i}>
            {deuxColonnes && d.intitules_colonnes?.[i] && <p className="mb-2 rounded-lg bg-creme px-3 py-1 text-[clamp(.65rem,1.4vw,.95rem)] font-extrabold text-prune">{d.intitules_colonnes[i]}</p>}
            <ul className="space-y-[1.2%] text-[clamp(.65rem,1.5vw,1.05rem)] leading-snug">
              {liste.map((p, j) => (
                <li key={j} className="flex gap-2">
                  <span className={`mt-[.45em] h-2 w-2 shrink-0 rounded-full ${d.type === "etapes" ? "bg-bleu" : "bg-framboise"}`} aria-hidden="true" />
                  <span className="whitespace-pre-line">{p}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {d.a_retenir && <p className="mt-2 rounded-xl border-l-4 border-framboise bg-rose/15 px-4 py-2 text-[clamp(.6rem,1.3vw,.9rem)] font-semibold">{d.a_retenir}</p>}
    </div>
  );
}

/** Diaporama 16:9 au graphisme ESME : flèches, clavier, vignettes et notes du formateur. */
export function Diaporama({ diapos }: { diapos: DiapoEcran[] }) {
  const [i, setI] = useState(0);
  const [notes, setNotes] = useState(false);
  const aller = useCallback((n: number) => setI(Math.max(0, Math.min(diapos.length - 1, n))), [diapos.length]);

  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") aller(i + 1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") aller(i - 1);
    };
    window.addEventListener("keydown", clavier);
    return () => window.removeEventListener("keydown", clavier);
  }, [i, aller]);

  if (!diapos.length) return <p className="p-8 text-center text-texte">Aucune diapositive à afficher.</p>;
  const d = diapos[i];
  return (
    <div className="grid h-full gap-4 p-4 lg:grid-cols-[1fr_200px]">
      <div className="flex min-h-0 flex-col gap-3">
        <div className="relative mx-auto aspect-video w-full max-w-5xl overflow-hidden rounded-2xl shadow-2xl ring-1 ring-black/5" data-testid="diapositive">
          <div key={i} className="h-full animate-apparition"><Diapositive d={d} /></div>
        </div>
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-3">
          <button type="button" onClick={() => aller(i - 1)} disabled={i === 0} aria-label="Diapositive précédente" className="grid h-10 w-10 place-items-center rounded-full bg-white text-xl font-bold text-bleu shadow disabled:opacity-40">‹</button>
          <span className="text-sm font-bold text-nuit" aria-live="polite">{i + 1} / {diapos.length}</span>
          <button type="button" onClick={() => aller(i + 1)} disabled={i === diapos.length - 1} aria-label="Diapositive suivante" className="grid h-10 w-10 place-items-center rounded-full bg-white text-xl font-bold text-bleu shadow disabled:opacity-40">›</button>
          <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-white/70">
            <div className="h-full rounded-full bg-gradient-to-r from-bleu to-framboise transition-all duration-500" style={{ width: `${((i + 1) / diapos.length) * 100}%` }} />
          </div>
          {diapos.some((x) => x.notes) && (
            <button type="button" aria-pressed={notes} onClick={() => setNotes(!notes)} className="rounded-xl bg-white px-3 py-2 text-sm font-bold text-bleu shadow">
              {notes ? "Masquer les notes" : "Notes du formateur"}
            </button>
          )}
        </div>
        {notes && d.notes && <p className="mx-auto w-full max-w-5xl whitespace-pre-line rounded-xl bg-white p-4 text-sm shadow animate-apparition">{d.notes}</p>}
      </div>
      <ol className="hidden min-h-0 space-y-2 overflow-y-auto pr-1 lg:block" aria-label="Vignettes">
        {diapos.map((x, n) => (
          <li key={n}>
            <button
              type="button" onClick={() => setI(n)} aria-current={n === i ? "true" : undefined}
              className={`w-full rounded-xl border-2 p-2 text-left text-xs transition ${n === i ? "border-framboise bg-white shadow-md" : "border-transparent bg-white/60 hover:bg-white"}`}
            >
              <span className="font-bold text-texte">{n + 1}.</span> <span className="font-semibold text-nuit">{x.titre}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Aperçu d'un fichier déposé : lu en texte côté serveur, affiché en diapositives. */
export function DiaporamaFichier({ url }: { url: string }) {
  const [etat, setEtat] = useState<{ diapos?: DiapoEcran[]; erreur?: string }>({});
  useEffect(() => {
    fetch(url).then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.erreur ?? "Aperçu impossible.");
      setEtat({ diapos: (j.diapos as { numero: number; texte: string; notes: string }[]).map((s) => {
        const [premiere, ...reste] = s.texte.split("\n").map((l) => l.trim()).filter(Boolean);
        return { genre: "contenu" as const, titre: premiere ?? `Partie ${s.numero}`, surtitre: `Page ${s.numero}`, points: reste.slice(0, 14), notes: s.notes };
      }) });
    }).catch((e: Error) => setEtat({ erreur: e.message }));
  }, [url]);
  if (etat.erreur) return <p role="alert" className="p-8 text-center text-framboise-fonce">{etat.erreur}</p>;
  if (!etat.diapos) return <p className="p-8 text-center text-texte">Lecture du fichier…</p>;
  return <Diaporama diapos={etat.diapos} />;
}
