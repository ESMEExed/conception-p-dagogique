"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Bouton qui ouvre un document dans une fenêtre par-dessus la page, sans le télécharger :
 * un PDF (affiché par le lecteur du navigateur) ou un contenu fourni (diaporama, texte).
 */
export function Visionneuse({ libelle, titre, src, children, telecharger, className }: {
  libelle: ReactNode;
  titre: string;
  /** Adresse d'un PDF servi « inline ». */
  src?: string;
  /** Contenu affiché à la place d'un PDF. */
  children?: ReactNode;
  telecharger?: string;
  className?: string;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [charge, setCharge] = useState(false);

  useEffect(() => {
    if (!ouverte) return;
    const clavier = (e: KeyboardEvent) => { if (e.key === "Escape") setOuverte(false); };
    window.addEventListener("keydown", clavier);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", clavier); document.body.style.overflow = ""; };
  }, [ouverte]);

  return (
    <>
      <button
        type="button" onClick={() => { setCharge(false); setOuverte(true); }}
        className={className ?? "inline-flex items-center gap-2 rounded-xl border-2 border-bleu/20 bg-white px-4 py-2 text-sm font-bold text-bleu hover:border-bleu"}
      >
        {libelle}
      </button>
      {ouverte && createPortal(
        <div className="fixed inset-0 z-50 flex flex-col bg-nuit/60 p-4 backdrop-blur-md animate-apparition sm:p-8" onMouseDown={() => setOuverte(false)}>
          <div
            role="dialog" aria-modal="true" aria-label={titre}
            className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-[0_30px_80px_-20px_rgba(23,66,144,0.6)] ring-1 ring-white/40"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="flex items-center gap-3 border-b border-gris px-5 py-3">
              <h2 className="min-w-0 flex-1 truncate font-extrabold text-nuit">{titre}</h2>
              {telecharger && <a href={telecharger} className="rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white hover:bg-nuit">Télécharger</a>}
              <button type="button" onClick={() => setOuverte(false)} aria-label="Fermer l’aperçu" className="grid h-9 w-9 place-items-center rounded-lg text-xl text-texte hover:bg-creme">×</button>
            </header>
            <div className="relative min-h-0 flex-1 bg-gris/30">
              {src ? (
                <>
                  {!charge && (
                    <div className="absolute inset-0 grid place-items-center text-sm text-texte">
                      <span className="flex items-center gap-3"><span className="h-5 w-5 animate-spin rounded-full border-2 border-gris border-t-framboise" aria-hidden="true" />Préparation de l’aperçu…</span>
                    </div>
                  )}
                  <iframe src={src} title={titre} onLoad={() => setCharge(true)} className="relative h-full w-full bg-transparent" />
                </>
              ) : (
                <div className="h-full overflow-auto">{children}</div>
              )}
            </div>
          </div>
        </div>
      , document.body)}
    </>
  );
}
