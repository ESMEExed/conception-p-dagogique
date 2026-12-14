"use client";
import { useActionState } from "react";
import { sauverEnTete, type Etat } from "../actions";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2";
const DISPOSITIFS = [
  ["inter", "Inter"],
  ["intra", "Intra"],
  ["poei", "POEI"],
  ["reconversion_vae", "Reconversion / VAE"],
] as const;

type Props = {
  programmeId: string;
  titre: string;
  duree: number;
  modalite: string;
  catalogue: string;
  dispositifs: string[];
};

export function EditeurEnTete(p: Props) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(sauverEnTete, {});
  return (
    <form action={action} className="grid gap-3 md:grid-cols-[2fr_auto_1fr_auto]" data-testid="en-tete">
      <input type="hidden" name="programme_id" value={p.programmeId} />
      <label className="flex flex-col gap-1 text-sm font-semibold md:col-span-4">Titre (à l’impératif)
        <input name="titre" defaultValue={p.titre} required className={`${champ} text-lg font-bold`} />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Durée
        <select name="duree_jours" defaultValue={String(p.duree)} className={champ}>
          {[0.5, 1, 1.5, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d === 0.5 ? "½ journée" : `${String(d).replace(".", ",")} jour${d > 1 ? "s" : ""}`}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Modalité
        <input name="modalite" defaultValue={p.modalite} list="modalites" className={champ} />
        <datalist id="modalites"><option>Présentiel</option><option>Distanciel</option><option>Distanciel ou présentiel</option></datalist>
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Catalogue
        <select name="catalogue" defaultValue={p.catalogue} className={champ}>
          <option value="socle">Socle</option>
          <option value="niche">Niche</option>
        </select>
      </label>
      <fieldset className="flex flex-col gap-1 text-sm font-semibold">
        <legend>Dispositifs</legend>
        <div className="flex flex-wrap gap-3 pt-2 font-normal">
          {DISPOSITIFS.map(([v, l]) => (
            <label key={v} className="flex items-center gap-1"><input type="checkbox" name="dispositifs" value={v} defaultChecked={p.dispositifs.includes(v)} />{l}</label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3 md:col-span-4">
        <button disabled={enCours} className="rounded-full bg-bleu px-5 py-2 text-sm font-bold text-white disabled:opacity-50">{enCours ? "Enregistrement…" : "Enregistrer l’en-tête"}</button>
        {etat.ok && <p role="status" className="text-sm text-bleu">{etat.ok}</p>}
        {etat.erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce">{etat.erreur}</p>}
      </div>
    </form>
  );
}
