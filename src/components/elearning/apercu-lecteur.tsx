"use client";
import { useState } from "react";

/**
 * Aperçu du vrai lecteur (le même que dans le paquet SCORM), en largeur ordinateur ou mobile.
 * `ecran` : identifiant d'un écran à ouvrir directement.
 */
export function ApercuLecteur({ id, titre, ecran }: { id: string; titre: string; ecran?: string }) {
  const [mobile, setMobile] = useState(false);
  const [cle, setCle] = useState(0);
  const src = `/api/elearning/${id}/lecteur${ecran ? `?ecran=${ecran}` : ""}`;
  const bouton = (actif: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-bold ${actif ? "bg-bleu text-white" : "border border-gris bg-white text-bleu hover:border-bleu"}`;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Largeur de l’aperçu">
        <button type="button" className={bouton(!mobile)} aria-pressed={!mobile} onClick={() => setMobile(false)}>Ordinateur</button>
        <button type="button" className={bouton(mobile)} aria-pressed={mobile} onClick={() => setMobile(true)}>Mobile</button>
        <button type="button" className="ml-auto text-sm font-semibold text-bleu underline" onClick={() => setCle((n) => n + 1)}>Recharger</button>
        <a href={src} target="_blank" rel="noopener" className="text-sm font-semibold text-bleu underline">Ouvrir dans un nouvel onglet</a>
      </div>
      <div className="flex justify-center rounded-2xl bg-nuit/5 p-3">
        <iframe
          key={cle}
          src={src}
          title={`Aperçu du module : ${titre}`}
          className="h-[720px] rounded-xl border border-gris bg-white shadow-sm transition-[width]"
          style={{ width: mobile ? 390 : "100%" }}
        />
      </div>
    </div>
  );
}
