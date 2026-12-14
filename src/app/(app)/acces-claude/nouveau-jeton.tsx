"use client";
import { useActionState, useState } from "react";
import { nouveauJeton, type EtatJeton } from "./actions";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal";

export function NouveauJeton({ urlMcp }: { urlMcp: string }) {
  const [etat, action, enCours] = useActionState<EtatJeton, FormData>(nouveauJeton, {});
  const [copie, setCopie] = useState(false);
  const commande = etat.jeton ? `claude mcp add --transport http esme-forge ${urlMcp} --header "Authorization: Bearer ${etat.jeton}"` : "";
  return (
    <div className="space-y-4">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 font-semibold">Nom du jeton
          <input name="libelle" required placeholder="Claude Code – poste bureau" className={`${champ} w-72`} />
        </label>
        <label className="flex flex-col gap-1 font-semibold">Validité
          <select name="validite" defaultValue="90" className={champ}>
            <option value="30">30 jours</option>
            <option value="90">90 jours</option>
            <option value="365">1 an</option>
            <option value="aucune">Sans expiration</option>
          </select>
        </label>
        <button disabled={enCours} className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60">
          {enCours ? "Création…" : "Créer un jeton"}
        </button>
      </form>
      {etat.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{etat.erreur}</p>}
      {etat.jeton && (
        <div role="status" className="space-y-3 rounded-xl border-l-8 border-rose bg-creme p-4">
          <p className="font-bold">Jeton « {etat.libelle} » créé. Copiez-le maintenant : il ne sera plus jamais affiché.</p>
          <code data-testid="jeton" className="block break-all rounded-lg bg-white p-3 text-sm">{etat.jeton}</code>
          <p className="text-sm">Pour Claude Code, dans un terminal :</p>
          <code className="block break-all rounded-lg bg-white p-3 text-sm">{commande}</code>
          <button type="button" onClick={() => navigator.clipboard.writeText(commande).then(() => setCopie(true))}
            className="rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white">
            {copie ? "Commande copiée" : "Copier la commande"}
          </button>
          <p className="text-sm text-texte">Ne le collez ni dans un e-mail ni dans une conversation : il donne accès à ESME Forge avec vos droits. En cas de doute, révoquez-le.</p>
        </div>
      )}
    </div>
  );
}
