"use client";
import { useActionState } from "react";
import { inviter, type Etat } from "./actions";
import { LIBELLES_ROLES, ROLES } from "@/lib/roles";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2";

export function FormulaireInvitation() {
  const [etat, action, enCours] = useActionState<Etat, FormData>(inviter, {});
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
        {enCours ? "Envoi…" : "Inviter"}
      </button>
      {etat.ok && <p role="status" className="text-sm text-bleu md:col-span-4">{etat.ok}</p>}
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce md:col-span-4">{etat.erreur}</p>}
    </form>
  );
}
