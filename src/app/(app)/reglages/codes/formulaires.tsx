"use client";
import Link from "next/link";
import { useActionState } from "react";
import type { CandidatCodification } from "@/lib/codes-esme";
import { LIBELLES_STATUTS } from "@/components/ui";
import { attribuerCodesEnLot, noterCodesTableau, type EtatLot } from "./actions";

const champ = "rounded-xl border border-gris bg-white px-3 py-2 text-sm";

function Bilan({ etat }: { etat: EtatLot }) {
  return (
    <>
      {etat.ok && <p role="status" className="text-sm font-semibold text-bleu">{etat.ok}</p>}
      {etat.erreur && <p role="alert" className="text-sm text-framboise-fonce">{etat.erreur}</p>}
      {etat.details?.length ? <ul className="list-disc pl-5 text-sm">{etat.details.map((d, i) => <li key={i}>{d}</li>)}</ul> : null}
    </>
  );
}

export function FormationsACoder({ candidats }: { candidats: CandidatCodification[] }) {
  const [etat, action, enCours] = useActionState<EtatLot, FormData>(attribuerCodesEnLot, {});
  if (!candidats.length) return <><p className="text-sm">Toutes les formations en conception ont un code ESME (ou un code catalogue).</p><Bilan etat={etat} /></>;
  return (
    <form action={action} className="space-y-3">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="entete-tableau text-left">
            <tr><th className="p-2">Attribuer</th><th className="p-2">Réf. actuelle</th><th className="p-2">Formation</th><th className="p-2">Statut</th><th className="p-2">Code de base</th></tr>
          </thead>
          <tbody>
            {candidats.map((c) => (
              <tr key={c.id} className="border-t border-gris">
                <td className="p-2"><input type="checkbox" name="programme" value={c.id} defaultChecked aria-label={`Attribuer un code ESME à ${c.titre}`} /></td>
                <td className="p-2 font-mono">{c.ref ?? "—"}</td>
                <td className="p-2"><Link href={`/programmes/${c.id}`} className="text-bleu underline">{c.titre}</Link></td>
                <td className="p-2">{LIBELLES_STATUTS[c.statut] ?? c.statut}</td>
                <td className="p-2"><input name={`base_${c.id}`} defaultValue={c.baseProposee} maxLength={12} aria-label={`Code de base de ${c.titre}`} className={`${champ} w-28 font-mono`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button disabled={enCours} className="rounded-xl bg-bleu px-5 py-2 text-sm font-bold text-white disabled:opacity-50">
        {enCours ? "Attribution…" : "Attribuer les codes ESME aux formations cochées"}
      </button>
      <Bilan etat={etat} />
    </form>
  );
}

export function CodesTableau() {
  const [etat, action, enCours] = useActionState<EtatLot, FormData>(noterCodesTableau, {});
  return (
    <form action={action} className="space-y-3">
      <label className="flex flex-col gap-1 text-sm font-semibold">Codes déjà attribués (un par ligne, ou séparés par des virgules)
        <textarea name="codes" rows={5} className={`${champ} font-mono`} placeholder={"IA 100X1\nIA 100X2\nCYB 100X1"} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Observation
        <input name="observation" maxLength={200} className={champ} placeholder="Déjà attribué dans le Tableau de suivi des références" />
      </label>
      <button disabled={enCours} className="rounded-xl bg-bleu px-5 py-2 text-sm font-bold text-white disabled:opacity-50">Ajouter au registre</button>
      <Bilan etat={etat} />
    </form>
  );
}
