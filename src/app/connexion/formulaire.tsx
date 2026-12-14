"use client";
import { useActionState } from "react";
import { envoyerLienMagique, type EtatConnexion } from "./actions";

export function FormulaireConnexion() {
  const [etat, action, enCours] = useActionState<EtatConnexion, FormData>(envoyerLienMagique, { statut: "initial" });

  if (etat.statut === "envoye") {
    return (
      <p role="status" className="rounded-xl bg-sable p-4 text-texte">
        Si cette adresse correspond à un compte ESME Forge, un lien de connexion vient d’être envoyé.
        Il est valable une heure.
      </p>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm font-semibold">Adresse e-mail professionnelle</label>
      <input
        id="email" name="email" type="email" required autoComplete="email"
        // React vide le formulaire après l'envoi : on garde l'adresse saisie en cas d'erreur.
        key={etat.email} defaultValue={etat.email}
        className="rounded-xl border-2 border-gris bg-white px-4 py-3 text-nuit focus:border-bleu"
        placeholder="prenom.nom@esme.fr"
      />
      {etat.statut === "erreur" && <p role="alert" className="text-sm text-framboise-fonce">{etat.message}</p>}
      <button
        type="submit" disabled={enCours}
        className="mt-2 rounded-full bg-bleu px-6 py-3 font-bold text-white transition hover:bg-nuit disabled:opacity-60"
      >
        {enCours ? "Envoi…" : "Recevoir mon lien de connexion"}
      </button>
    </form>
  );
}
