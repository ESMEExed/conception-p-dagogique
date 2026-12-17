import { LIVRABLES, type Livrable } from "@/lib/couverture";

const COURT: Record<Livrable, string> = { fiche: "Fiche", deroule: "Déroulé", support: "Support", memo: "Mémo", exercices: "Exercices" };

/** Une pastille par livrable : pleine s'il existe, en pointillé sinon (texte lisible, pas seulement la couleur). */
export function PastillesLivrables({ presents }: { presents: Set<Livrable> | undefined }) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Livrables">
      {LIVRABLES.map(([l, libelle]) => {
        const a = presents?.has(l) ?? false;
        return (
          <li
            key={l}
            title={`${libelle} : ${a ? "oui" : "non"}`}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${a ? "bg-bleu text-white" : "border border-dashed border-gris text-texte/70"}`}
          >
            <span aria-hidden="true">{a ? "✓ " : "– "}</span>{COURT[l]}<span className="sr-only"> : {a ? "oui" : "non"}</span>
          </li>
        );
      })}
    </ul>
  );
}
