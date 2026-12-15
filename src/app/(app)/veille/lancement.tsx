"use client";
import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { lancerVeille, type EtatLancement } from "./actions";
import { FLUX, FLUX_ACTIFS, type Flux } from "@/lib/veille/regles";

const liste = (flux: Flux[]) => flux.map((f) => FLUX[f].libelle).join(", ");

/**
 * Le lancement rend la main tout de suite : la recherche continue sur le serveur.
 * Tant qu'un flux est en cours, la page se rafraîchit toutes les 5 secondes pour afficher le résultat.
 */
export function LancementVeille({ iaDisponible, enCours }: { iaDisponible: boolean; enCours: Flux[] }) {
  const [etat, action, envoi] = useActionState<EtatLancement, FormData>(lancerVeille, {});
  const router = useRouter();
  const suivi = enCours.length > 0;

  useEffect(() => {
    if (!suivi) return;
    const minuteur = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(minuteur);
  }, [suivi, router]);

  const tousOccupes = FLUX_ACTIFS.every((f) => enCours.includes(f));
  return (
    <form action={action} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button name="flux" value="tous" disabled={envoi || !iaDisponible || tousOccupes}
          className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60">
          Lancer les 5 flux
        </button>
        {FLUX_ACTIFS.map((f) => (
          <button key={f} name="flux" value={f} disabled={envoi || !iaDisponible || enCours.includes(f)}
            title={enCours.includes(f) ? "Recherche déjà en cours pour ce flux" : undefined}
            className="rounded-full border-2 border-bleu px-4 py-2 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-60">
            {FLUX[f].libelle}{enCours.includes(f) ? " (en cours…)" : ""}
          </button>
        ))}
      </div>
      {!iaDisponible && (
        <p className="text-sm text-texte">Recherche web indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur. Vous pouvez saisir une note à la main.</p>
      )}
      {etat.erreur && <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{etat.erreur}</p>}
      {(etat.lances || etat.dejaEnCours) && (
        <div role="status" className="space-y-1 rounded-xl bg-creme p-4">
          {!!etat.lances?.length && (
            <p>
              <strong>Veille lancée</strong> : {liste(etat.lances)}. La recherche prend une à deux minutes par flux ;
              vous pouvez lancer un autre flux ou changer de page. Le résultat s’affiche dans « Derniers lancements ».
            </p>
          )}
          {!!etat.dejaEnCours?.length && <p>Déjà en cours, non relancé : {liste(etat.dejaEnCours)}.</p>}
        </div>
      )}
      {suivi && <p className="text-sm text-texte">En cours : {liste(enCours)}. Cette page se met à jour toute seule.</p>}
    </form>
  );
}
