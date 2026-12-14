"use client";
import { useActionState, useState } from "react";
import { enregistrerPoids, type Etat } from "./actions";
import type { Critere } from "@/lib/scoring";

export function FormulairePoids({ criteres }: { criteres: Critere[] }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(enregistrerPoids, {});
  const [poids, setPoids] = useState(Object.fromEntries(criteres.map((c) => [c.code, c.poids])));
  const total = Object.values(poids).reduce((s, v) => s + (Number(v) || 0), 0);
  return (
    <form action={action}>
      <table className="w-full text-left">
        <thead className="text-sm text-texte"><tr><th className="py-2">Critère</th><th className="w-28">Poids</th></tr></thead>
        <tbody className="divide-y divide-gris">
          {criteres.map((c) => (
            <tr key={c.code}>
              <td className="py-2">{c.libelle}</td>
              <td>
                <input
                  type="number" min={0} max={100} name={`poids_${c.code}`} value={poids[c.code]} aria-label={`Poids : ${c.libelle}`}
                  onChange={(e) => setPoids({ ...poids, [c.code]: Number(e.target.value) })}
                  className="w-20 rounded-lg border-2 border-gris px-2 py-1"
                />
              </td>
            </tr>
          ))}
          <tr className="font-extrabold">
            <td className="py-2">Total</td>
            <td className={total === 100 ? "text-bleu" : "text-framboise-fonce"}>{total} / 100</td>
          </tr>
        </tbody>
      </table>
      <button disabled={enCours || total !== 100} className="mt-4 rounded-full bg-bleu px-5 py-2.5 font-bold text-white disabled:opacity-50">
        Enregistrer la pondération
      </button>
      {etat.ok && <p role="status" className="mt-3 text-sm text-bleu">{etat.ok}</p>}
      {etat.erreur && <p role="alert" className="mt-3 text-sm text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
