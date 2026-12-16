/**
 * Visuel d'attente ESME : le logo qui respire, entouré d'un anneau framboise qui tourne,
 * et un message. Utilisé au chargement des pages et pendant les générations par l'IA.
 */
export function AttenteEsme({ message = "Chargement…", detail, compact = false }: { message?: string; detail?: string; compact?: boolean }) {
  const taille = compact ? "h-14 w-14" : "h-24 w-24";
  return (
    <div role="status" aria-live="polite" className={`flex items-center gap-5 ${compact ? "" : "flex-col py-16 text-center"}`}>
      <div className={`relative grid ${taille} shrink-0 place-items-center`}>
        <span className="absolute inset-0 animate-spin rounded-full border-4 border-rose/40 border-t-framboise [animation-duration:1.4s]" aria-hidden="true" />
        <span className="absolute inset-2 rounded-full bg-white shadow-md" aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/fiche-prog/png/logo.png" alt="" className={`relative ${compact ? "h-7" : "h-12"} w-auto animate-respire`} />
      </div>
      <div>
        <p className="font-bold text-nuit">{message}</p>
        {detail && <p className="mt-1 text-sm text-texte">{detail}</p>}
      </div>
    </div>
  );
}
