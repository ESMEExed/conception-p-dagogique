import type { Deroule } from "@/lib/pipeline/schemas";
import type { Mentions } from "@/components/fiche-catalogue";

const nombre = (n: number) => String(n).replace(".", ",");
const COLONNES: [string, string][] = [
  ["Horaire", "w-[7%]"],
  ["Durée", "w-[5%]"],
  ["Objectif pédagogique général", "w-[13%]"],
  ["Sous-objectifs opérationnels", "w-[16%]"],
  ["Méthodes et activités", "w-[15%]"],
  ["Contenus abordés", "w-[18%]"],
  ["Ressources et moyens", "w-[13%]"],
  ["Suivi et évaluation", "w-[13%]"],
];

/**
 * Déroulé pédagogique au graphisme ESME (A4 paysage) : bandeau d'en-tête, objectif
 * stratégique, un tableau par bloc (J-3, modules, après) dont l'en-tête se répète sur
 * chaque page, mentions ESME. Sert à l'aperçu et à l'export PDF.
 */
export function DerouleEsme({ deroule, titre, reference, modalite, dureeJours, heures, mentions }: {
  deroule: Deroule; titre: string; reference: string | null; modalite: string; dureeJours: number; heures: number; mentions: Mentions;
}) {
  return (
    <article className="deroule-esme mx-auto max-w-[297mm] bg-white text-[7.6pt] leading-snug text-nuit">
      <style>{`
        @page { size: A4 landscape; margin: 10mm 10mm 11mm; }
        @page :first { margin-top: 0; }
        @media print { html, body { background: white !important; } }
        .deroule-esme { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        .deroule-esme thead { display: table-header-group; }
        .deroule-esme tr { break-inside: avoid; }
        .deroule-esme h2 { break-after: avoid; }
        @media screen { .deroule-esme { padding: 0 10mm 10mm; box-shadow: 0 10px 40px rgb(22 34 89 / .15); margin-block: 2rem; } }
      `}</style>

      <header className="relative -mx-[10mm] mb-4 flex items-center gap-6 overflow-hidden bg-gradient-to-r from-nuit via-bleu to-prune px-[10mm] py-5 text-white">
        <div className="absolute -right-12 -top-20 h-52 w-52 rounded-full bg-framboise/30" aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fiche-prog/png/logo-blanc.png" alt="ESME Executive Education" className="relative h-14 w-auto" />
        <div className="relative border-l-2 border-framboise pl-5">
          <p className="text-[8pt] font-bold uppercase tracking-[0.2em] text-rose">Déroulé pédagogique{reference ? ` · ${reference}` : ""}</p>
          <h1 className="text-[16pt] font-extrabold leading-tight">{titre}</h1>
          <p className="mt-0.5 text-[8.5pt] text-white/85">{modalite} · {nombre(dureeJours)} jour{dureeJours > 1 ? "s" : ""} · {nombre(heures)} h</p>
        </div>
      </header>

      <p className="mb-4 rounded-lg border-l-4 border-framboise bg-creme px-4 py-2 text-[9pt]">
        <strong className="text-bleu">Objectif de la formation : </strong>{deroule.objectif_strategique}
      </p>

      {deroule.blocs.map((b, i) => (
        <section key={i} className="mb-4">
          <h2 className={`mb-0 rounded-t-lg px-3 py-1.5 text-[9.5pt] font-extrabold text-white ${b.type === "module" ? "bg-bleu" : "bg-prune"}`}>{b.titre}</h2>
          <table className="w-full table-fixed border-collapse">
            <thead>
              <tr className="bg-rose/40 text-left align-bottom">
                {COLONNES.map(([c, l]) => <th key={c} className={`${l} border border-gris px-1.5 py-1 text-[7pt] font-extrabold uppercase tracking-wide text-nuit`}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {b.lignes.map((l, k) => (
                <tr key={k} className="align-top odd:bg-white even:bg-creme/70">
                  <td className="border border-gris px-1.5 py-1 font-semibold text-bleu">{l.horaire}</td>
                  <td className="border border-gris px-1.5 py-1 text-center">{l.duree_heures ? `${nombre(l.duree_heures)} h` : ""}</td>
                  <td className="border border-gris px-1.5 py-1 font-bold">{l.objectif_general}</td>
                  <td className="whitespace-pre-line border border-gris px-1.5 py-1">{l.sous_objectifs}</td>
                  <td className="whitespace-pre-line border border-gris px-1.5 py-1">{l.methodes}</td>
                  <td className="whitespace-pre-line border border-gris px-1.5 py-1">{l.contenus}</td>
                  <td className="whitespace-pre-line border border-gris px-1.5 py-1">{l.ressources}</td>
                  <td className="whitespace-pre-line border border-gris px-1.5 py-1">{l.evaluation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}

      <footer className="flex items-center gap-3 border-t-2 border-framboise pt-2 text-[7pt] text-texte" style={{ breakInside: "avoid" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fiche-prog/png/logo.png" alt="" className="h-6 w-auto" />
        <p>ESME Executive Education · NDA {mentions.nda} · Référente handicap : {mentions.referente_handicap} ({mentions.contact_handicap}) · {mentions.contact}</p>
      </footer>
    </article>
  );
}
