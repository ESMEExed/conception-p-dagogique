import type { Memo } from "@/lib/livrables/schemas";
import type { Mentions } from "@/components/fiche-catalogue";

/**
 * Fiche mémo au graphisme ESME (A4 portrait, une à deux pages) : bandeau bleu nuit avec
 * logo blanc, rubriques numérotées en cartes, méthode en étapes, pièges, « dès demain »,
 * glossaire, mentions ESME. Sert à l'aperçu et à l'export PDF.
 */
export function MemoEsme({ memo, titre, reference, mentions }: { memo: Memo; titre: string; reference: string | null; mentions: Mentions }) {
  return (
    <article className="memo-esme mx-auto max-w-[210mm] bg-white text-[9.5pt] leading-snug text-nuit">
      <style>{`
        @page { size: A4; margin: 13mm 12mm 14mm; }
        @page :first { margin-top: 0; }
        @media print { html, body { background: white !important; } }
        .memo-esme { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .memo-esme .bloc { break-inside: avoid; }
        @media screen { .memo-esme { padding: 0 12mm 12mm; box-shadow: 0 10px 40px rgb(22 34 89 / .15); margin-block: 2rem; } }
      `}</style>

      <header className="relative -mx-[12mm] mb-6 overflow-hidden bg-gradient-to-br from-nuit via-bleu to-prune px-[12mm] pb-7 pt-8 text-white">
        <div className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-framboise/30" aria-hidden="true" />
        <div className="absolute right-24 top-20 h-24 w-24 rounded-full bg-lilas/30" aria-hidden="true" />
        <div className="relative flex items-start gap-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/fiche-prog/png/logo-blanc.png" alt="ESME Executive Education" className="h-16 w-auto" />
          <div className="border-l-2 border-framboise pl-5">
            <p className="text-[8.5pt] font-bold uppercase tracking-[0.2em] text-rose">Fiche mémo{reference ? ` · ${reference}` : ""}</p>
            <h1 className="mt-1 text-[19pt] font-extrabold leading-tight">{memo.titre}</h1>
            <p className="mt-1 text-[9pt] text-white/80">{titre}</p>
          </div>
        </div>
        <p className="relative mt-5 max-w-[150mm] rounded-xl bg-white/12 px-4 py-2.5 text-[10.5pt] font-semibold italic backdrop-blur">{memo.accroche}</p>
      </header>

      <section className="grid grid-cols-2 gap-3">
        {memo.rubriques.map((r, i) => (
          <div key={i} className="bloc rounded-xl border border-gris bg-white p-3.5 shadow-[0_2px_0_#d1d9e8]">
            <h2 className="mb-1.5 flex items-center gap-2 text-[10.5pt] font-extrabold text-bleu">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-framboise text-[9pt] text-white">{i + 1}</span>
              {r.titre}
            </h2>
            <ul className="space-y-1">
              {r.points.map((p, j) => (
                <li key={j} className="flex gap-2"><span className="mt-[0.45em] h-1.5 w-1.5 shrink-0 rounded-full bg-framboise" />{p}</li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {memo.methode.length > 0 && (
        <section className="bloc mt-4 rounded-xl bg-creme p-4">
          <h2 className="mb-2 text-[10.5pt] font-extrabold uppercase tracking-wide text-bleu">La méthode</h2>
          <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(memo.methode.length, 3)}, minmax(0, 1fr))` }}>
            {memo.methode.map((m, i) => {
              const [libelle, ...reste] = m.split(" : ");
              return (
                <li key={i} className="relative rounded-lg bg-white p-2.5 pl-10">
                  <span className="absolute left-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-bleu text-[9pt] font-extrabold text-white">{i + 1}</span>
                  {reste.length ? <><strong className="text-nuit">{libelle}</strong> : {reste.join(" : ")}</> : m}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="mt-4 grid grid-cols-2 gap-3">
        {memo.pieges.length > 0 && (
          <div className="bloc rounded-xl border-l-4 border-framboise bg-rose/15 p-3.5">
            <h2 className="mb-1.5 text-[10.5pt] font-extrabold text-framboise-fonce">Pièges à éviter</h2>
            <ul className="space-y-1">{memo.pieges.map((p, i) => <li key={i} className="flex gap-2"><span className="font-extrabold text-framboise-fonce">✕</span>{p}</li>)}</ul>
          </div>
        )}
        {memo.des_demain.length > 0 && (
          <div className="bloc rounded-xl border-l-4 border-bleu bg-gris/35 p-3.5">
            <h2 className="mb-1.5 text-[10.5pt] font-extrabold text-bleu">Dès demain</h2>
            <ul className="space-y-1">{memo.des_demain.map((p, i) => <li key={i} className="flex gap-2"><span className="font-extrabold text-bleu">✓</span>{p}</li>)}</ul>
          </div>
        )}
      </section>

      {memo.glossaire.length > 0 && (
        <section className="bloc mt-4">
          <h2 className="mb-2 text-[10.5pt] font-extrabold uppercase tracking-wide text-bleu">Glossaire</h2>
          <dl className="grid grid-cols-2 gap-x-5 gap-y-1.5">
            {memo.glossaire.map((g, i) => (
              <div key={i} className="border-b border-gris pb-1.5"><dt className="inline font-bold text-prune">{g.terme}</dt> <dd className="inline">— {g.definition}</dd></div>
            ))}
          </dl>
        </section>
      )}

      <footer className="bloc mt-6 flex items-center gap-3 border-t-2 border-framboise pt-2.5 text-[7.5pt] text-texte">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fiche-prog/png/logo.png" alt="" className="h-7 w-auto" />
        <p>
          ESME Executive Education · NDA {mentions.nda} · Référente handicap : {mentions.referente_handicap} ({mentions.contact_handicap})
          <br />{mentions.contact}
        </p>
      </footer>
    </article>
  );
}
