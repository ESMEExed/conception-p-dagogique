"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ONGLETS = [
  { suffixe: "", libelle: "Fiche programme", icone: "M4 4h12v16H4z M8 8h4 M8 12h4 M8 16h2" },
  { suffixe: "/deroule", libelle: "Déroulé pédagogique", icone: "M4 6h16 M4 12h16 M4 18h10" },
  { suffixe: "/support", libelle: "Support de cours", icone: "M3 5h18v11H3z M12 16v4 M8 20h8" },
  { suffixe: "/exercices", libelle: "Exercices", icone: "M5 4h14v16H5z M9 9l2 2 4-4 M9 15h6" },
  { suffixe: "/elearning", libelle: "E-learning", icone: "M3 5h18v12H3z M8 21h8 M10 8.5v5l4-2.5z" },
] as const;

/** Rubriques d'une formation : onglets qui suivent la page affichée. L'onglet E-learning suit le réglage de visibilité du module. */
export function OngletsFormation({ id, elearning = false }: { id: string; elearning?: boolean }) {
  const chemin = usePathname();
  const base = `/programmes/${id}`;
  const actif = ONGLETS.findLast((o) => o.suffixe && chemin.startsWith(base + o.suffixe))?.suffixe ?? "";
  return (
    <nav aria-label="Rubriques de la formation" className="mb-6 flex flex-wrap gap-1 rounded-2xl verre/80 p-1.5 shadow-sm backdrop-blur">
      {ONGLETS.filter((o) => elearning || o.suffixe !== "/elearning").map((o) => {
        const courant = o.suffixe === actif;
        return (
          <Link
            key={o.libelle}
            href={base + o.suffixe}
            aria-current={courant ? "page" : undefined}
            className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${
              courant ? "bg-gradient-to-r from-bleu to-nuit text-white shadow-md shadow-bleu/25" : "text-nuit hover:bg-creme hover:text-bleu"
            }`}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"><path d={o.icone} /></svg>
            {o.libelle}
          </Link>
        );
      })}
    </nav>
  );
}
