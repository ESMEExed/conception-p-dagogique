"use client";
import { useActionState } from "react";
import { genererDesIdees, type EtatGeneration } from "../actions";
import { ENJEUX } from "@/lib/idees/referentiel";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal";

export function FormulaireGenerationIdees({ notes, iaDisponible, preselection = [] }: { notes: { id: string; titre: string; flux: string }[]; iaDisponible: boolean; preselection?: string[] }) {
  const [etat, action, enCours] = useActionState<EtatGeneration, FormData>(genererDesIdees, {});
  return (
    <form action={action} className="space-y-6">
      <label className="flex flex-col gap-1 font-semibold">Notes de terrain
        <textarea name="notes" rows={8} defaultValue={etat.notes} className={champ}
          placeholder="Compte rendu de rendez-vous client, échanges avec un OPCO, appel d’offres repéré, besoin exprimé par une entreprise…" />
        <span className="text-sm font-normal text-texte">N’y mettez aucune donnée personnelle (nom, coordonnées) : seules les informations utiles à l’offre comptent.</span>
      </label>

      <fieldset>
        <legend className="font-semibold">Notes de veille</legend>
        {notes.length ? (
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto rounded-xl bg-creme p-3">
            {notes.map((n) => (
              <label key={n.id} className="flex items-start gap-2">
                <input type="checkbox" name="veille" value={n.id} defaultChecked={preselection.includes(n.id)} className="mt-1 h-4 w-4 accent-bleu" />
                <span>{n.titre} <span className="text-xs text-texte">({n.flux})</span></span>
              </label>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-sm text-texte">Aucune note de veille pour l’instant : lancez une veille depuis la page Veille, ou appuyez-vous sur les notes de terrain.</p>
        )}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Nombre d’idées
          <select name="nombre" defaultValue="3" className={champ}>
            {[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Enjeu
          <select name="enjeu" defaultValue="" className={champ}>
            <option value="">Laisser l’IA proposer</option>
            {ENJEUX.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Catalogue
          <select name="catalogue" defaultValue="" className={champ}>
            <option value="">Laisser l’IA proposer</option>
            <option value="socle">Socle</option>
            <option value="niche">Niche</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={enCours || !iaDisponible} className="rounded-full bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit disabled:opacity-60">
          {enCours ? "Idéation en cours…" : "Générer et noter les idées"}
        </button>
        {enCours && <p role="status" className="text-texte">Claude propose, argumente et note les idées : comptez une à deux minutes.</p>}
      </div>
      {etat.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
