"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { detaillerDeroule, revenirDerouleAutomatique } from "./actions";

/** Abandonne les modifications du déroulé (retour au déroulé du pipeline ou de départ). */
export function BoutonRevenirAuto({ id }: { id: string }) {
  const [enCours, demarrer] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button" disabled={enCours}
      onClick={() => {
        if (!confirm("Abandonner toutes les modifications du déroulé et revenir au déroulé construit automatiquement ?")) return;
        demarrer(async () => { await revenirDerouleAutomatique(id); router.refresh(); });
      }}
      className="rounded-xl px-3 py-1.5 text-sm font-bold text-framboise-fonce hover:bg-rose/30 disabled:opacity-50"
    >
      Annuler toutes les modifications
    </button>
  );
}

/** Fait détailler tout le déroulé par l'IA (horaires et durées inchangés). */
export function BoutonDetailler({ id, origine }: { id: string; origine: string }) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<{ ok?: string; erreur?: string }>();
  const router = useRouter();
  return (
    <div>
      <button
        type="button" disabled={enCours}
        onClick={() => {
          const msg = origine === "modifie"
            ? "Faire détailler toutes les séquences par l’IA ? Vos textes actuels seront remplacés (horaires et durées inchangés)."
            : "Faire détailler toutes les séquences par l’IA ? Horaires et durées restent les mêmes.";
          if (!confirm(msg)) return;
          setEtat(undefined);
          demarrer(async () => { setEtat(await detaillerDeroule(id)); router.refresh(); });
        }}
        className="rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60"
      >
        {enCours ? "Détail en cours (une à trois minutes)…" : "✨ Détailler le déroulé avec l’IA"}
      </button>
      {etat && (
        <p role={etat.erreur ? "alert" : "status"} className={`mt-2 text-sm font-semibold ${etat.erreur ? "text-framboise-fonce" : "text-bleu"}`}>
          {etat.erreur ?? etat.ok}
        </p>
      )}
    </div>
  );
}
