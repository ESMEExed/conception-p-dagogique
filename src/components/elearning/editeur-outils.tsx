"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Etat } from "@/app/(app)/elearning/actions";
import { changerForme, creerApercu, proposerReecriture } from "@/app/(app)/elearning/editeur-actions";
import { LIBELLES_GENRE, type Genre } from "@/lib/elearning/activites";
import { DUREES_APERCU } from "@/lib/elearning/editeur";
import { AttenteEsme } from "@/components/attente-esme";
import { Message, useEtatGarde } from "./commun";
import { boutonPrincipal, boutonSecondaire, champ } from "./styles";

/** Bouton du plan : après un ajout ou une duplication, l'écran créé est ouvert. */
export function BoutonPlan({ action, children, className, confirmer, libelle }: {
  action: () => Promise<Etat & { ecran?: string }>; children: ReactNode; className: string; confirmer?: string; libelle?: string;
}) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Etat>();
  const router = useRouter();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className={className}
        disabled={enCours}
        aria-label={libelle}
        onClick={() => {
          if (confirmer && !window.confirm(confirmer)) return;
          demarrer(async () => {
            const r = await action();
            setEtat(r.erreur ? r : undefined);
            if (r.ecran) router.push(`?ecran=${r.ecran}`, { scroll: false });
            router.refresh();
          });
        }}
      >
        {children}
      </button>
      <Message etat={etat} />
    </span>
  );
}

/** Changer la forme de l'activité : le contenu est repris, l'ancienne forme reste dans les versions. */
export function ChangerForme({ id, ecranId, actuelle }: { id: string; ecranId: string; actuelle: Genre | null }) {
  const [genre, setGenre] = useState<Genre>(actuelle ?? "qcm");
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useEtatGarde(`forme:${ecranId}`);
  const router = useRouter();
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1">
          <span className="mb-0.5 block text-xs font-semibold text-texte">Forme de l’activité</span>
          <select className={champ} value={genre} onChange={(e) => setGenre(e.target.value as Genre)}>
            {(Object.keys(LIBELLES_GENRE) as Genre[]).map((g) => <option key={g} value={g}>{LIBELLES_GENRE[g]}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={boutonSecondaire}
          disabled={enCours || genre === actuelle}
          onClick={() => demarrer(async () => { setEtat(await changerForme(id, ecranId, genre)); router.refresh(); })}
        >
          {enCours ? "Un instant…" : "Changer de forme"}
        </button>
      </div>
      <Message etat={etat} />
    </div>
  );
}

/** Demander une réécriture à l'IA : elle revient en proposition avant / après. */
export function Reecrire({ id, ecranId }: { id: string; ecranId: string }) {
  const [consigne, setConsigne] = useState("");
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Etat>();
  const router = useRouter();
  return (
    <div>
      <label className="block">
        <span className="mb-0.5 block text-xs font-semibold text-texte">Consigne pour l’IA (facultative)</span>
        <textarea className={champ} rows={2} value={consigne} placeholder="Ex. : des distracteurs plus réalistes, un vocabulaire plus simple…" onChange={(e) => setConsigne(e.target.value)} />
      </label>
      <button
        type="button"
        className={`${boutonSecondaire} mt-2`}
        disabled={enCours}
        onClick={() => demarrer(async () => { setEtat(await proposerReecriture(id, ecranId, consigne)); setConsigne(""); router.refresh(); })}
      >
        {enCours ? "Réécriture en cours…" : "Proposer une réécriture"}
      </button>
      {enCours && <div className="mt-2"><AttenteEsme compact message="L’IA réécrit l’activité…" detail="Comptez une à deux minutes." /></div>}
      <Message etat={etat} />
    </div>
  );
}

/** Créer un lien d'aperçu protégé ; le lien complet n'est affiché qu'une fois. */
export function CreerApercu({ id }: { id: string }) {
  const [jours, setJours] = useState<number>(7);
  const [lien, setLien] = useState("");
  const [copie, setCopie] = useState(false);
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Etat>();
  const router = useRouter();
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label>
          <span className="mb-0.5 block text-xs font-semibold text-texte">Valable</span>
          <select className={champ} value={jours} onChange={(e) => setJours(Number(e.target.value))}>
            {DUREES_APERCU.map((d) => <option key={d} value={d}>{d === 1 ? "1 jour" : `${d} jours`}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={boutonPrincipal}
          disabled={enCours}
          onClick={() => demarrer(async () => {
            const r = await creerApercu(id, jours);
            setEtat(r);
            setCopie(false);
            setLien(r.lien ? `${window.location.origin}${r.lien}` : "");
            router.refresh();
          })}
        >
          {enCours ? "Un instant…" : "Créer un lien d’aperçu"}
        </button>
      </div>
      <Message etat={etat} />
      {lien && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input readOnly className={`${champ} min-w-0 flex-1 font-mono text-xs`} value={lien} aria-label="Lien d’aperçu à transmettre" onFocus={(e) => e.target.select()} />
          <button type="button" className="text-sm font-semibold text-bleu underline" onClick={async () => { await navigator.clipboard?.writeText(lien).catch(() => {}); setCopie(true); }}>
            {copie ? "Copié" : "Copier"}
          </button>
        </div>
      )}
    </div>
  );
}
