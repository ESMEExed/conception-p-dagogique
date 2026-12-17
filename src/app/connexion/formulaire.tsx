"use client";
import { useActionState } from "react";
import { connecterMotDePasse, envoyerLienMagique, type EtatConnexion } from "./actions";

const champ = "rounded-xl border border-gris bg-white px-4 py-3 text-nuit focus:border-bleu";
const bouton = "mt-2 rounded-xl bg-bleu px-6 py-3 font-bold text-white transition hover:bg-nuit disabled:opacity-60";

export function FormulaireMotDePasse({ suivant }: { suivant?: string }) {
  const [etat, action, enCours] = useActionState<EtatConnexion, FormData>(connecterMotDePasse, { statut: "initial" });
  return (
    <form action={action} className="flex flex-col gap-3">
      {suivant && <input type="hidden" name="suivant" value={suivant} />}
      <label htmlFor="email" className="text-sm font-semibold">Adresse e-mail</label>
      <input
        id="email" name="email" type="email" required autoComplete="username"
        key={etat.email} defaultValue={etat.email} className={champ} placeholder="prenom.nom@esme.fr"
      />
      <label htmlFor="mdp" className="text-sm font-semibold">Mot de passe</label>
      <input id="mdp" name="mdp" type="password" required autoComplete="current-password" className={champ} />
      {etat.statut === "erreur" && <p role="alert" className="text-sm text-framboise-fonce">{etat.message}</p>}
      <button type="submit" disabled={enCours} className={bouton}>{enCours ? "Connexion…" : "Se connecter"}</button>
    </form>
  );
}

export function FormulaireLien() {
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
        key={etat.email} defaultValue={etat.email} className={champ} placeholder="prenom.nom@esme.fr"
      />
      {etat.statut === "erreur" && <p role="alert" className="text-sm text-framboise-fonce">{etat.message}</p>}
      <button type="submit" disabled={enCours} className={bouton}>{enCours ? "Envoi…" : "Recevoir mon lien de connexion"}</button>
    </form>
  );
}
