"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { revenirDerouleAutomatique } from "./actions";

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
