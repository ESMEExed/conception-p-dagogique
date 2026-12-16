"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { supprimerFormation } from "./actions";

/** Liste déroulante de toutes les formations : choisir une formation ouvre sa page. */
export function AllerAFormation({ formations }: { formations: { id: string; libelle: string }[] }) {
  const router = useRouter();
  return (
    <label className="flex flex-col gap-1 text-sm font-semibold md:flex-row md:items-center md:gap-3">
      Aller directement à une formation
      <select
        defaultValue=""
        onChange={(e) => e.target.value && router.push(`/programmes/${e.target.value}`)}
        className="rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal md:min-w-[28rem]"
      >
        <option value="">Choisir dans la liste ({formations.length})…</option>
        {formations.map((f) => <option key={f.id} value={f.id}>{f.libelle}</option>)}
      </select>
    </label>
  );
}

/** Supprime une formation après confirmation (fiche, versions, déroulé, supports et exercices). */
export function SupprimerFormation({ id, titre }: { id: string; titre: string }) {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState("");
  return (
    <>
      <button
        type="button"
        disabled={enCours}
        aria-label={`Supprimer la formation ${titre}`}
        onClick={() => {
          if (!confirm(`Supprimer définitivement « ${titre} » ?\n\nLa fiche, ses versions, le déroulé, le support de cours et les exercices seront supprimés.`)) return;
          demarrer(async () => {
            const r = await supprimerFormation(id);
            if (r?.erreur) setErreur(r.erreur);
          });
        }}
        className="rounded-full border-2 border-framboise-fonce px-3 py-1 text-sm font-bold text-framboise-fonce hover:bg-framboise-fonce hover:text-white disabled:opacity-50"
      >
        {enCours ? "Suppression…" : "Supprimer"}
      </button>
      {erreur && <span role="alert" className="block text-sm text-framboise-fonce">{erreur}</span>}
    </>
  );
}
