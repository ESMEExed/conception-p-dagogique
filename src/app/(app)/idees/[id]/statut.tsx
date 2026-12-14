"use client";
import { useActionState, useState } from "react";
import { changerStatutIdee, type EtatIdee } from "../actions";

export function ChangerStatut({ id, statut, verrouillee }: { id: string; statut: string; verrouillee: boolean }) {
  const [etat, action, enCours] = useActionState<EtatIdee, FormData>(changerStatutIdee.bind(null, id), {});
  const [rejet, setRejet] = useState(false);
  if (verrouillee) return null;
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {statut !== "retenue" && (
          <button name="statut" value="retenue" disabled={enCours} className="rounded-full bg-bleu px-4 py-2 text-sm font-bold text-white hover:bg-nuit">Retenir</button>
        )}
        {statut !== "proposee" && (
          <button name="statut" value="proposee" disabled={enCours} className="rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu">Remettre en proposition</button>
        )}
        {statut !== "rejetee" && !rejet && (
          <button type="button" onClick={() => setRejet(true)} className="rounded-full bg-framboise px-4 py-2 text-sm font-bold text-nuit">Rejeter…</button>
        )}
      </div>
      {rejet && (
        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">Motif du rejet
            <input name="motif" required className="rounded-xl border-2 border-gris px-3 py-2 font-normal" placeholder="Ex. : public trop restreint, offre concurrente déjà installée" />
          </label>
          <button name="statut" value="rejetee" disabled={enCours} className="self-start rounded-full bg-framboise px-4 py-2 text-sm font-bold text-nuit">Confirmer le rejet</button>
        </div>
      )}
      {etat.erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
