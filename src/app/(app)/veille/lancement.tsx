"use client";
import Link from "next/link";
import { useActionState } from "react";
import { lancerVeille, type EtatLancement } from "./actions";
import { FLUX, FLUX_ACTIFS } from "@/lib/veille/regles";

const STATUT_BILAN = { reussie: "Note enregistrée", sans_source: "Aucune source vérifiable", echec: "Échec", en_cours: "En cours" } as const;

export function LancementVeille({ iaDisponible }: { iaDisponible: boolean }) {
  const [etat, action, enCours] = useActionState<EtatLancement, FormData>(lancerVeille, {});
  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button name="flux" value="tous" disabled={enCours || !iaDisponible}
          className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60">
          Lancer les 5 flux
        </button>
        {FLUX_ACTIFS.map((f) => (
          <button key={f} name="flux" value={f} disabled={enCours || !iaDisponible}
            className="rounded-full border-2 border-bleu px-4 py-2 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-60">
            {FLUX[f].libelle}
          </button>
        ))}
      </div>
      {!iaDisponible && (
        <p className="text-sm text-texte">Recherche web indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur. Vous pouvez saisir une note à la main.</p>
      )}
      {enCours && <p role="status" className="text-texte">Recherche et lecture des sources en cours : comptez une à trois minutes.</p>}
      {etat.erreur && <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{etat.erreur}</p>}
      {etat.bilans && (
        <div role="status" className="space-y-2 rounded-xl bg-creme p-4">
          <ul className="space-y-1">
            {etat.bilans.map((b) => (
              <li key={b.flux}>
                <strong>{FLUX[b.flux].libelle}</strong> : {STATUT_BILAN[b.statut]} — {b.message}{" "}
                {b.note_id && <Link href={`/veille/${b.note_id}`} className="font-semibold text-bleu underline">Voir la note</Link>}
              </li>
            ))}
          </ul>
          {!!etat.rejetes?.length && (
            <details>
              <summary className="cursor-pointer font-semibold">Faits écartés ({etat.rejetes.length})</summary>
              <ul className="mt-2 list-disc space-y-1 pl-6 text-sm">
                {etat.rejetes.map((r, i) => <li key={i}>{r.texte} <em className="text-texte">({r.motif})</em></li>)}
              </ul>
            </details>
          )}
        </div>
      )}
    </form>
  );
}
