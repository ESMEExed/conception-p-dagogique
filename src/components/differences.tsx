import { differences } from "@/lib/fiche/texte";

/** Différences mot à mot : ajouts surlignés en bleu, retraits barrés en framboise. */
export function Differences({ avant, apres }: { avant: string; apres: string }) {
  const morceaux = differences(avant, apres);
  const inchange = morceaux.every((m) => m.type === "egal");
  return (
    <div className="rounded-xl border-2 border-gris bg-white p-4 text-sm leading-relaxed whitespace-pre-wrap" data-testid="differences">
      {inchange && <p className="mb-2 font-semibold text-texte">Aucune différence.</p>}
      {morceaux.map((m, i) =>
        m.type === "ajout" ? (
          <ins key={i} className="mx-px rounded bg-bleu/15 px-0.5 text-nuit no-underline">{m.texte}</ins>
        ) : m.type === "retrait" ? (
          <del key={i} className="mx-px rounded bg-rose/50 px-0.5 text-framboise-fonce">{m.texte}</del>
        ) : (
          <span key={i}>{m.texte}</span>
        ),
      )}
    </div>
  );
}
