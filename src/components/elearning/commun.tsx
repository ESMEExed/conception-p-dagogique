"use client";
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AttenteEsme } from "@/components/attente-esme";
import type { Etat } from "@/app/(app)/elearning/actions";
import { boutonPrincipal } from "./styles";


/**
 * Message gardé quelques secondes au-delà d'un rafraîchissement : un composant remonté après
 * l'enregistrement (sa clé change avec le contenu) affiche encore « Activité enregistrée. ».
 */
const memoire = new Map<string, { etat: Etat; quand: number }>();
export function useEtatGarde(cle: string): [Etat | undefined, (e: Etat | undefined) => void] {
  const [etat, setEtat] = useState<Etat | undefined>(() => {
    const m = memoire.get(cle);
    memoire.delete(cle);
    return m && Date.now() - m.quand < 5000 ? m.etat : undefined;
  });
  return [etat, (e) => { if (e) memoire.set(cle, { etat: e, quand: Date.now() }); else memoire.delete(cle); setEtat(e); }];
}

export function Message({ etat }: { etat: Etat | undefined }) {
  if (!etat?.ok && !etat?.erreur) return null;
  return (
    <p role={etat.erreur ? "alert" : "status"} className={`mt-2 text-sm font-semibold ${etat.erreur ? "text-framboise-fonce" : "text-bleu"}`}>
      {etat.erreur ?? etat.ok}
    </p>
  );
}

/** Bouton qui appelle une action serveur, avec état d'attente et message de retour. */
export function BoutonAction({ action, children, className = boutonPrincipal, confirmer, attente }: {
  action: () => Promise<Etat>; children: ReactNode; className?: string; confirmer?: string; attente?: string;
}) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Etat>();
  const router = useRouter();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={enCours}
        className={className}
        onClick={() => {
          if (confirmer && !window.confirm(confirmer)) return;
          demarrer(async () => {
            setEtat(await action());
            router.refresh();
          });
        }}
      >
        {enCours ? attente ?? "Un instant…" : children}
      </button>
      <Message etat={etat} />
    </span>
  );
}

/** Formulaire relié à une action serveur (useActionState). */
export function Formulaire({ action, children, className, bouton = "Enregistrer" }: {
  action: (e: Etat, f: FormData) => Promise<Etat>; children: ReactNode; className?: string; bouton?: string;
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  return (
    <form action={envoyer} className={className}>
      {children}
      <div className="mt-3 flex items-center gap-3">
        <button type="submit" disabled={enCours} className={boutonPrincipal}>{enCours ? "Enregistrement…" : bouton}</button>
        <Message etat={etat} />
      </div>
    </form>
  );
}

/**
 * Suivi d'une tâche IA lancée en arrière-plan : tant qu'elle tourne, la page se rafraîchit
 * toutes les 5 secondes ; on peut aussi quitter la page (une notification préviendra).
 */
export function SuiviTache({ libelle, enCours, statut, message }: { libelle: string; enCours: boolean; statut: string; message?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!enCours) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [enCours, router]);
  if (enCours) {
    return (
      <div className="mb-6 rounded-2xl border border-bleu/30 bg-white/80 p-4 shadow-sm">
        <AttenteEsme compact message={`${libelle} en cours…`} detail={`${message ? `${message} ` : ""}Cela prend en général une à trois minutes${message ? " par étape" : ""}. Vous pouvez quitter la page : une notification vous préviendra.`} />
      </div>
    );
  }
  if (statut === "echec") {
    return (
      <p role="alert" className="mb-6 rounded-2xl border border-framboise/40 bg-framboise/10 p-4 text-sm font-semibold text-framboise-fonce">
        {libelle} : échec. {message ?? ""} Vous pouvez relancer.
      </p>
    );
  }
  return null;
}
