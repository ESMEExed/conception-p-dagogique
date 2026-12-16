"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AttenteEsme } from "@/components/attente-esme";
import { genererLivrable, reprendreLivrables } from "@/app/(app)/programmes/[id]/livrables-actions";

/** Bouton de génération : confirme avant de remplacer un livrable existant. */
export function BoutonGenerer({ id, rubrique, existe, desactive, libelle }: { id: string; rubrique: "support" | "exercices"; existe: boolean; desactive?: string; libelle: string }) {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState("");
  const router = useRouter();
  return (
    <div>
      <button
        type="button"
        disabled={enCours || Boolean(desactive)}
        title={desactive}
        onClick={() => {
          if (existe && !confirm("Régénérer remplacera la version actuelle. Continuer ?")) return;
          setErreur("");
          demarrer(async () => {
            const r = await genererLivrable(id, rubrique);
            if (r.erreur) setErreur(r.erreur);
            router.refresh();
          });
        }}
        className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-bleu to-prune px-6 py-3 font-bold text-white shadow-md hover:shadow-lg hover:brightness-110 disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current transition-transform group-hover:rotate-12">
          <path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9zM5 15l.7 1.6L7.3 17.3 5.7 18 5 19.6 4.3 18 2.7 17.3l1.6-.7z" />
        </svg>
        {enCours ? "Lancement…" : existe ? `Régénérer ${libelle}` : `Générer ${libelle}`}
      </button>
      {erreur && <p role="alert" className="mt-2 text-sm font-semibold text-framboise-fonce">{erreur}</p>}
      {desactive && <p className="mt-2 text-sm text-texte">{desactive}</p>}
    </div>
  );
}

const ETAPES_MESSAGE = [
  "Claude relit la fiche et le déroulé…",
  "Construction des séquences du module…",
  "Rédaction des diapositives et des notes du formateur…",
  "Mise au format ESME…",
];

/**
 * Suivi en direct d'une génération : barre de progression par partie, messages qui
 * défilent, rafraîchissement automatique et reprise si la rédaction s'est interrompue.
 */
export function SuiviGeneration({ id, faites, total, libelle }: { id: string; faites: number; total: number; libelle: string }) {
  const router = useRouter();
  const [tic, setTic] = useState(0);
  useEffect(() => {
    const rafraichir = setInterval(() => router.refresh(), 5000);
    const message = setInterval(() => setTic((t) => t + 1), 4000);
    const reprise = setInterval(() => void reprendreLivrables(id), 30000);
    return () => [rafraichir, message, reprise].forEach(clearInterval);
  }, [id, router]);
  const pct = Math.round((faites / Math.max(1, total)) * 100);
  return (
    <div className="rounded-2xl border-2 border-rose/60 bg-gradient-to-br from-white to-creme p-5">
      <AttenteEsme compact message={`${libelle} en cours de génération`} detail={ETAPES_MESSAGE[tic % ETAPES_MESSAGE.length]} />
      <div className="mt-4" aria-label={`Progression : ${faites} partie(s) sur ${total}`}>
        <div className="flex justify-between text-sm font-semibold text-texte">
          <span>{faites} / {total} partie{total > 1 ? "s" : ""} rédigée{faites > 1 ? "s" : ""}</span>
          <span>{pct} %</span>
        </div>
        <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-gris/60">
          <div className="barre-ia h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(6, pct)}%` }} />
        </div>
        <p className="mt-2 text-xs text-texte">Environ deux minutes par module. Vous pouvez quitter la page : la génération continue et la page se met à jour toute seule.</p>
      </div>
    </div>
  );
}
