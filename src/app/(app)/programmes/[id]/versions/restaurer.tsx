"use client";
import { useActionState } from "react";
import { restaurer, type Etat } from "../actions";

export function BoutonRestaurer({ programmeId, numero }: { programmeId: string; numero: number }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(restaurer, {});
  return (
    <form action={action} className="flex items-center gap-3">
      <input type="hidden" name="programme_id" value={programmeId} />
      <input type="hidden" name="numero" value={numero} />
      <button disabled={enCours} className="rounded-full bg-bleu px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {enCours ? "Restauration…" : `Restaurer la version ${numero}`}
      </button>
      {etat.ok && <p role="status" className="text-sm text-bleu">{etat.ok}</p>}
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
