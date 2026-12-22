"use client";
import { useState, useTransition } from "react";
import { creerLienAssistant, revoquerLienAssistant, type EtatAssistant } from "@/app/(app)/programmes/[id]/assistant-actions";
import { DUREES_LIEN_JOURS } from "@/lib/assistant-apprenant/regles";
import { boutonPrincipal, champ } from "@/components/elearning/styles";

function Retour({ etat }: { etat?: EtatAssistant }) {
  if (!etat?.ok && !etat?.erreur) return null;
  return (
    <p role="status" className={`mt-2 rounded-xl px-3 py-2 text-sm ${etat.erreur ? "bg-rose/40 text-framboise-fonce" : "bg-bleu/10 text-nuit"}`}>
      {etat.erreur ?? etat.ok}
    </p>
  );
}

export function CreerLienAssistant({ id }: { id: string }) {
  const [jours, setJours] = useState<number>(90);
  const [lien, setLien] = useState("");
  const [copie, setCopie] = useState(false);
  const [etat, setEtat] = useState<EtatAssistant>();
  const [enCours, demarrer] = useTransition();
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label>
          <span className="mb-0.5 block text-xs font-semibold text-texte">Valable</span>
          <select className={champ} value={jours} onChange={(e) => setJours(Number(e.target.value))}>
            {DUREES_LIEN_JOURS.map((d) => <option key={d} value={d}>{d === 365 ? "1 an" : `${d} jours`}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={boutonPrincipal}
          disabled={enCours}
          onClick={() => demarrer(async () => {
            const r = await creerLienAssistant(id, jours);
            setEtat(r);
            setCopie(false);
            setLien(r.lien ? `${window.location.origin}${r.lien}` : "");
          })}
        >
          {enCours ? "Lecture du cours…" : "Créer le lien de l’assistant"}
        </button>
      </div>
      <Retour etat={etat} />
      {lien && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input readOnly className={`${champ} min-w-0 flex-1 font-mono text-xs`} value={lien} aria-label="Lien de l’assistant à donner aux apprenants" onFocus={(e) => e.target.select()} />
          <button type="button" className="text-sm font-semibold text-bleu underline" onClick={async () => { await navigator.clipboard?.writeText(lien).catch(() => {}); setCopie(true); }}>
            {copie ? "Copié" : "Copier"}
          </button>
        </div>
      )}
    </div>
  );
}

export function RevoquerLienAssistant({ id, lienId }: { id: string; lienId: string }) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<EtatAssistant>();
  return (
    <span>
      <button
        type="button"
        disabled={enCours}
        className="text-sm font-semibold text-framboise-fonce underline disabled:opacity-60"
        onClick={() => {
          if (!confirm("Révoquer ce lien ? Les apprenants ne pourront plus poser de questions avec.")) return;
          demarrer(async () => setEtat(await revoquerLienAssistant(id, lienId)));
        }}
      >
        Révoquer
      </button>
      {etat?.erreur && <span className="ml-2 text-xs text-framboise-fonce">{etat.erreur}</span>}
    </span>
  );
}
