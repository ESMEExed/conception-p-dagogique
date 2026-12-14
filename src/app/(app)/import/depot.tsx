"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { deposer, type EtatDepot } from "./actions";

export function FormulaireDepot() {
  const [etat, action, enCours] = useActionState<EtatDepot, FormData>(deposer, {});
  return (
    <form action={action} className="space-y-4">
      <label className="flex flex-col gap-2 font-semibold">
        Fichier à importer
        <input
          type="file"
          name="fichier"
          required
          accept=".xlsx,.csv,.docx,.pdf"
          className="rounded-xl border-2 border-dashed border-gris bg-white px-4 py-6 font-normal file:mr-4 file:rounded-full file:border-0 file:bg-rose file:px-4 file:py-2 file:font-bold file:text-nuit"
        />
        <span className="text-sm font-normal text-texte">
          Excel (.xlsx), CSV, Word (.docx) ou PDF, 4 Mo au maximum. Le fichier n’est pas conservé : seules les lignes lues le sont.
        </span>
      </label>
      <div className="flex items-center gap-4">
        <button disabled={enCours} className="rounded-full bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit disabled:opacity-60">
          {enCours ? "Lecture du fichier…" : "Lire le fichier"}
        </button>
      </div>
      {etat.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}

/** Bouton d'envoi qui signale le traitement en cours (formulaires d'action serveur). */
export function Envoyer({ children, enCours, className = "" }: { children: React.ReactNode; enCours: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={`rounded-full px-5 py-2.5 font-bold disabled:opacity-60 ${className}`}>
      {pending ? enCours : children}
    </button>
  );
}
