"use client";
import { useActionState, useState, useTransition } from "react";
import { enregistrer, reinitialiser, type EtatConsigne } from "./actions";

export function FormulaireConsigne(props: {
  code: string;
  titre: string;
  texte: string;
  usage: "conception" | "courant";
  definitif: boolean;
  personnalisee: boolean;
  modeles: { conception: string; courant: string };
}) {
  const [etat, action, enCours] = useActionState(enregistrer.bind(null, props.code), {} as EtatConsigne);
  const [retour, setRetour] = useState<EtatConsigne | null>(null);
  const [reinit, demarrer] = useTransition();
  const message = retour ?? etat;
  return (
    <form action={action} className="space-y-3" aria-label={`Consigne ${props.code}`}>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Consigne de {props.code} · {props.titre}
        <textarea name="consigne" defaultValue={props.texte} rows={7} required minLength={20} className="rounded-xl border border-gris p-3 font-normal leading-relaxed" />
      </label>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2 font-semibold">
          Modèle
          <select name="usage" defaultValue={props.usage} className="rounded-lg border border-gris px-2 py-1 font-normal">
            <option value="conception">Conception ({props.modeles.conception})</option>
            <option value="courant">Tâche courante ({props.modeles.courant})</option>
          </select>
        </label>
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" name="definitif" defaultChecked={props.definitif} className="h-4 w-4" />
          Texte définitif (n’est plus un brouillon)
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button disabled={enCours} onClick={() => setRetour(null)} className="rounded-full bg-bleu px-5 py-2 font-bold text-white hover:bg-nuit disabled:opacity-50">Enregistrer</button>
        {props.personnalisee && (
          <button
            type="button"
            disabled={reinit}
            onClick={() => demarrer(async () => setRetour(await reinitialiser(props.code)))}
            className="rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-50"
          >
            Revenir au brouillon livré
          </button>
        )}
      </div>
      {message.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{message.erreur}</p>}
      {message.ok && <p role="status" className="font-semibold text-bleu">{message.ok}</p>}
    </form>
  );
}
