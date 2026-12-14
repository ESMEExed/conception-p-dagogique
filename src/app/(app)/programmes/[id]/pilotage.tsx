"use client";
import { useActionState } from "react";
import { attribuerFormateur, changerStatut, type Etat } from "./actions";

const STATUTS = [
  ["brouillon", "Brouillon"],
  ["revue_formateur", "En revue formateur"],
  ["valide_pedagogie", "Validé pédagogie"],
  ["publie", "Publié"],
] as const;

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 text-sm";

export function ChoixStatut({ programmeId, statut }: { programmeId: string; statut: string }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(changerStatut, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="programme_id" value={programmeId} />
      <label className="flex flex-col gap-1 text-sm font-semibold">Statut
        <select name="statut" defaultValue={statut} className={champ}>
          {STATUTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </label>
      <button disabled={enCours} className="rounded-full bg-bleu px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Appliquer</button>
      {etat.ok && <p role="status" className="w-full text-sm text-bleu">{etat.ok}</p>}
      {etat.erreur && <p role="alert" className="w-full text-sm text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}

type Personne = { id: string; nom: string; email: string };

export function Formateurs({ programmeId, attribues, disponibles }: { programmeId: string; attribues: Personne[]; disponibles: Personne[] }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(attribuerFormateur, {});
  return (
    <div className="space-y-2">
      <ul className="space-y-1 text-sm" data-testid="formateurs">
        {attribues.map((f) => (
          <li key={f.id} className="flex items-center justify-between gap-2">
            <span><strong>{f.nom || f.email}</strong> <span className="text-texte">{f.email}</span></span>
            <form action={action}>
              <input type="hidden" name="programme_id" value={programmeId} />
              <input type="hidden" name="profil_id" value={f.id} />
              <button name="retirer" value="1" className="text-xs font-bold text-framboise-fonce underline">Retirer</button>
            </form>
          </li>
        ))}
        {!attribues.length && <li className="text-texte">Aucun formateur attribué.</li>}
      </ul>
      {disponibles.length > 0 && (
        <form action={action} className="flex gap-2">
          <input type="hidden" name="programme_id" value={programmeId} />
          <select name="profil_id" aria-label="Formateur à attribuer" className={`${champ} min-w-0 flex-1`}>
            {disponibles.map((f) => <option key={f.id} value={f.id}>{f.nom || f.email}</option>)}
          </select>
          <button disabled={enCours} className="rounded-full bg-nuit px-4 py-2 text-sm font-bold text-white">Attribuer</button>
        </form>
      )}
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce">{etat.erreur}</p>}
    </div>
  );
}
