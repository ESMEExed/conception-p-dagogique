"use client";
import { useActionState } from "react";
import { creerCompte, reinitialiserMotDePasse, type Etat } from "./actions";
import { LIBELLES_ROLES, ROLES } from "@/lib/roles";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2";

/** Mot de passe provisoire : affiché une seule fois, à transmettre de vive voix ou par message interne. */
function MotDePasseAffiche({ mdp }: { mdp: string }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2">
      <code data-testid="mdp-provisoire" className="select-all rounded-lg bg-sable px-3 py-1 font-mono text-base text-nuit">{mdp}</code>
      <span className="text-xs text-texte">Affiché une seule fois. La personne le remplacera à sa première connexion.</span>
    </span>
  );
}

export function FormulaireCompte() {
  const [etat, action, enCours] = useActionState<Etat, FormData>(creerCompte, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end">
      <label className="flex flex-col gap-1 text-sm font-semibold">E-mail<input name="email" type="email" required className={champ} /></label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Nom<input name="nom" required className={champ} /></label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Rôle
        <select name="role" defaultValue="formateur" className={champ}>
          {ROLES.map((r) => <option key={r} value={r}>{LIBELLES_ROLES[r]}</option>)}
        </select>
      </label>
      <button disabled={enCours} className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60">
        {enCours ? "Création…" : "Créer le compte"}
      </button>
      {etat.ok && (
        <p role="status" className="text-sm text-bleu md:col-span-4">
          {etat.ok} Mot de passe provisoire :{etat.mdp && <MotDePasseAffiche mdp={etat.mdp} />}
        </p>
      )}
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce md:col-span-4">{etat.erreur}</p>}
    </form>
  );
}

export function BoutonNouveauMotDePasse({ id, nom }: { id: string; nom: string }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(reinitialiserMotDePasse, {});
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      {etat.mdp ? (
        <span role="status" className="text-sm text-bleu">{etat.ok}<MotDePasseAffiche mdp={etat.mdp} /></span>
      ) : (
        <button disabled={enCours} aria-label={`Nouveau mot de passe pour ${nom}`} className="text-sm font-bold text-bleu disabled:opacity-60">
          {enCours ? "…" : "Nouveau mot de passe"}
        </button>
      )}
      {etat.erreur && <span role="alert" className="block text-sm text-framboise-fonce">{etat.erreur}</span>}
    </form>
  );
}
