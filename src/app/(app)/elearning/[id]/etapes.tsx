"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

type Etape = { cle: string; libelle: string; disponible: boolean; validee: boolean };

/** Les cinq étapes de création ; les validations humaines sont marquées d'une coche. */
export function Etapes({ id, etapes }: { id: string; etapes: Etape[] }) {
  const chemin = usePathname();
  const base = `/elearning/${id}`;
  return (
    <nav aria-label="Étapes du module" className="mb-6">
      <ol className="flex flex-wrap gap-1 rounded-2xl verre/80 p-1.5 shadow-sm backdrop-blur">
        {etapes.map((x, i) => {
          const href = x.cle === "cadrage" ? base : `${base}/${x.cle}`;
          const courant = x.cle === "cadrage" ? chemin === base : chemin.startsWith(href);
          const contenu = (
            <>
              <span aria-hidden="true" className={`grid h-6 w-6 place-items-center rounded-full text-xs font-extrabold ${courant ? "bg-white text-bleu" : x.validee ? "bg-bleu text-white" : "bg-creme text-nuit"}`}>
                {x.validee ? "✓" : i + 1}
              </span>
              {x.libelle}
              {x.validee && <span className="sr-only"> (validée)</span>}
            </>
          );
          return (
            <li key={x.cle}>
              {x.disponible ? (
                <Link
                  href={href}
                  aria-current={courant ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${courant ? "bg-gradient-to-r from-bleu to-nuit text-white shadow-md shadow-bleu/25" : "text-nuit hover:bg-creme hover:text-bleu"}`}
                >
                  {contenu}
                </Link>
              ) : (
                <span aria-disabled="true" title="Étape à venir" className="flex cursor-not-allowed items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-texte/60">{contenu}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
