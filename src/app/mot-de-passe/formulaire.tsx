"use client";
import { useActionState } from "react";
import { changerMotDePasse, type EtatMdp } from "./actions";

const champ = "rounded-xl border-2 border-gris bg-white px-4 py-3 text-nuit focus:border-bleu";

export function FormulaireMotDePasse({ longueurMin }: { longueurMin: number }) {
  const [etat, action, enCours] = useActionState<EtatMdp, FormData>(changerMotDePasse, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="mdp" className="text-sm font-semibold">Nouveau mot de passe</label>
      <input id="mdp" name="mdp" type="password" required minLength={longueurMin} autoComplete="new-password" className={champ} />
      <p className="text-xs text-texte">{longueurMin} caractères minimum. Une phrase de plusieurs mots est facile à retenir et sûre.</p>
      <label htmlFor="confirmation" className="text-sm font-semibold">Confirmer le mot de passe</label>
      <input id="confirmation" name="confirmation" type="password" required autoComplete="new-password" className={champ} />
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce">{etat.erreur}</p>}
      <button disabled={enCours} className="mt-2 rounded-full bg-bleu px-6 py-3 font-bold text-white transition hover:bg-nuit disabled:opacity-60">
        {enCours ? "Enregistrement…" : "Enregistrer mon mot de passe"}
      </button>
    </form>
  );
}
