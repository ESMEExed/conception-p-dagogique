"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { creerElearningSimpleAction } from "@/app/(app)/elearning/simple-actions";
import type { Etat } from "@/app/(app)/elearning/actions";
import { LIBELLES_ORIGINE_SIMPLE, type OrigineSimple } from "@/lib/elearning/simple";
import { Message } from "./commun";
import { boutonPrincipal, champ } from "./styles";

/**
 * Mode simple : choisir la source (support de cours déposé ou déroulé), puis un seul bouton.
 * La création se poursuit en arrière-plan ; la page du module montre l'avancement.
 */
export function CreerElearningSimple({ programmeId, supports, deroulePret }: {
  programmeId: string; supports: { id: string; nom: string }[]; deroulePret: boolean;
}) {
  const [origine, setOrigine] = useState<OrigineSimple>(supports.length ? "support" : "deroule");
  const [fichier, setFichier] = useState(supports[0]?.id ?? "");
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<Etat>();
  const bloque = origine === "support" ? !fichier : !deroulePret;

  return (
    <div className="mt-3 rounded-xl bg-creme/60 p-4">
      <fieldset>
        <legend className="font-bold text-nuit">Créer le module à partir de…</legend>
        {(["support", "deroule"] as const).map((o) => (
          <label key={o} className="mt-2 flex cursor-pointer items-start gap-2 text-sm">
            <input type="radio" name="origine" value={o} checked={origine === o} onChange={() => setOrigine(o)} className="mt-1" />
            <span>
              <strong>{LIBELLES_ORIGINE_SIMPLE[o].titre}</strong>
              <span className="block text-texte">{LIBELLES_ORIGINE_SIMPLE[o].detail}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {origine === "support" && (
        supports.length ? (
          <label className="mt-3 block text-sm font-semibold">
            Support de cours
            <select className={`${champ} mt-1`} value={fichier} onChange={(ev) => setFichier(ev.target.value)}>
              {supports.map((f) => <option key={f.id} value={f.id}>{f.nom}</option>)}
            </select>
          </label>
        ) : (
          <p className="mt-3 text-sm">
            Aucun support lisible n’est déposé.{" "}
            <Link href={`/programmes/${programmeId}/support`} className="font-semibold text-bleu underline">Déposer le support de cours</Link>
            {" "}(PowerPoint, PDF, Word).
          </p>
        )
      )}
      {origine === "deroule" && !deroulePret && (
        <p className="mt-3 text-sm">
          Le déroulé actuel est le déroulé de départ, trop général pour en tirer un cours.{" "}
          <Link href={`/programmes/${programmeId}/deroule`} className="font-semibold text-bleu underline">Ouvrez le déroulé</Link>
          {" "}et cliquez sur « Détailler le déroulé avec l’IA ».
        </p>
      )}

      <button
        type="button"
        disabled={enCours || bloque}
        className={`${boutonPrincipal} mt-4`}
        onClick={() => demarrer(async () => setEtat(await creerElearningSimpleAction(programmeId, origine, origine === "support" ? fichier : "")))}
      >
        {enCours ? "Création…" : "Créer le module"}
      </button>
      <Message etat={etat} />
    </div>
  );
}
