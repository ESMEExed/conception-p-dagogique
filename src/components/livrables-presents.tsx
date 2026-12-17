import { LIVRABLES, type Livrable } from "@/lib/couverture";

const COURT: Record<Livrable, string> = { fiche: "Fiche", deroule: "Déroulé", support: "Support", memo: "Mémo", exercices: "Exercices" };

/** Une pastille par livrable : pleine s'il existe, en pointillé sinon (texte lisible, pas seulement la couleur). */
export function PastillesLivrables({ presents, retravaille }: { presents: Set<Livrable> | undefined; retravaille?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-1" aria-label="Livrables">
      {LIVRABLES.map(([l, libelle]) => {
        const a = presents?.has(l) ?? false;
        // Déroulé construit à partir de la fiche, pas encore retravaillé : coché, en clair
        const depart = l === "deroule" && a && !retravaille;
        const etat = !a ? "non" : depart ? "oui (de départ)" : l === "deroule" ? "oui (retravaillé)" : "oui";
        return (
          <li
            key={l}
            title={`${libelle} : ${etat}`}
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${!a ? "border border-dashed border-gris text-texte/70" : depart ? "border border-bleu bg-bleu/10 text-bleu" : "bg-bleu text-white"}`}
          >
            <span aria-hidden="true">{a ? "✓ " : "– "}</span>{COURT[l]}{depart && <span aria-hidden="true" className="font-semibold"> (départ)</span>}<span className="sr-only"> : {etat}</span>
          </li>
        );
      })}
    </ul>
  );
}
