"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AttenteEsme } from "@/components/attente-esme";
import { genererLivrable, reprendreLivrables } from "@/app/(app)/programmes/[id]/livrables-actions";

type Source = { id: string; nom: string };
type Mode = "reprise" | "etoffer";

const DEPARTS: { mode: Mode; titre: string; detail: string }[] = [
  { mode: "reprise", titre: "Remettre au graphisme ESME", detail: "Le contenu du formateur, tel quel, mis au format ESME. Diapositives découpées selon la durée." },
  { mode: "etoffer", titre: "Remettre au graphisme ESME et étoffer", detail: "Le contenu du formateur, enrichi : explications, cas de terrain, activités, synthèses." },
];

/**
 * Bouton de génération : confirme avant de remplacer un livrable existant. Avec des
 * supports déposés (`sources`), on choisit le point de départ : rédaction à partir du
 * déroulé, ou à partir du support du formateur (remis au graphisme ESME, ou étoffé).
 */
export function BoutonGenerer({ id, rubrique, existe, desactive, libelle, sources = [] }: {
  id: string; rubrique: "support" | "exercices"; existe: boolean; desactive?: string; libelle: string; sources?: Source[];
}) {
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState("");
  const [depart, setDepart] = useState<string>("");
  const [mode, setMode] = useState<Mode>("reprise");
  const router = useRouter();
  const fichier = sources.find((s) => s.id === depart);
  const intitule = enCours
    ? "Lancement…"
    : fichier
      ? DEPARTS.find((d) => d.mode === mode)!.titre
      : existe ? `Régénérer ${libelle}` : `Générer ${libelle}`;
  return (
    <div>
      {sources.length > 0 && (
        <fieldset className="mb-5 rounded-2xl border-2 border-gris bg-creme/60 p-4">
          <legend className="px-2 font-extrabold text-nuit">Point de départ</legend>
          <div className="grid gap-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-transparent bg-white p-3 has-[:checked]:border-bleu">
              <input type="radio" name={`depart-${rubrique}`} checked={!fichier} onChange={() => setDepart("")} className="mt-1 accent-bleu" />
              <span><span className="font-bold">Rédiger à partir du déroulé</span><span className="block text-sm text-texte">L’IA écrit le support complet, sans document de départ.</span></span>
            </label>
            {sources.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-transparent bg-white p-3 has-[:checked]:border-bleu">
                <input type="radio" name={`depart-${rubrique}`} checked={depart === s.id} onChange={() => setDepart(s.id)} className="mt-1 accent-bleu" />
                <span className="min-w-0"><span className="font-bold">Partir du support du formateur</span><span className="block break-words text-sm text-texte">{s.nom}</span></span>
              </label>
            ))}
          </div>
          {fichier && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Traitement du support du formateur">
              {DEPARTS.map((d) => (
                <label key={d.mode} className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-gris bg-white p-3 animate-apparition has-[:checked]:border-framboise has-[:checked]:bg-rose/10">
                  <input type="radio" name={`mode-${rubrique}`} checked={mode === d.mode} onChange={() => setMode(d.mode)} className="mt-1 accent-framboise" />
                  <span><span className="font-bold">{d.titre}</span><span className="block text-sm text-texte">{d.detail}</span></span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      )}
      <button
        type="button"
        disabled={enCours || Boolean(desactive)}
        title={desactive}
        onClick={() => {
          if (existe && !confirm("Cette génération remplacera la version actuelle. Continuer ?")) return;
          setErreur("");
          demarrer(async () => {
            const r = await genererLivrable(id, rubrique, fichier ? { fichierId: fichier.id, mode } : undefined);
            if (r.erreur) setErreur(r.erreur);
            router.refresh();
          });
        }}
        className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-bleu to-prune px-6 py-3 font-bold text-white shadow-md hover:shadow-lg hover:brightness-110 disabled:opacity-60"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current transition-transform group-hover:rotate-12">
          <path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9zM5 15l.7 1.6L7.3 17.3 5.7 18 5 19.6 4.3 18 2.7 17.3l1.6-.7z" />
        </svg>
        {intitule}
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
