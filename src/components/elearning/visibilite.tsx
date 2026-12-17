"use client";
import { useState, useTransition } from "react";
import { changerVisibilite, type Etat } from "@/app/(app)/elearning/actions";
import { LIBELLES_VISIBILITE, VISIBILITES, type Visibilite } from "@/lib/elearning/regles";
import { Message } from "./commun";

/** Réglages : qui voit le module e-learning (masqué tant que l'équipe ne l'a pas validé). */
export function ChoixVisibilite({ valeur }: { valeur: Visibilite }) {
  const [v, setV] = useState(valeur);
  const [etat, setEtat] = useState<Etat>();
  const [enCours, demarrer] = useTransition();
  return (
    <fieldset disabled={enCours}>
      <legend className="sr-only">Visibilité du module e-learning</legend>
      <div className="space-y-1.5 text-sm">
        {VISIBILITES.map((x) => (
          <label key={x} className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              name="visibilite-elearning"
              checked={v === x}
              onChange={() => {
                setV(x);
                demarrer(async () => setEtat(await changerVisibilite(x)));
              }}
              className="accent-bleu"
            />
            {LIBELLES_VISIBILITE[x]}
          </label>
        ))}
      </div>
      <Message etat={etat} />
    </fieldset>
  );
}
