/** Barre de note (sur 100 ou sur le poids d'un critère). */
export function BarreScore({ valeur, max, libelle }: { valeur: number | null; max: number; libelle?: string }) {
  if (valeur === null) return <span className="text-sm text-texte">Non notée</span>;
  const part = max ? Math.min(valeur / max, 1) : 0;
  const couleur = part >= 0.7 ? "bg-bleu" : part >= 0.5 ? "bg-prune" : "bg-framboise";
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`${libelle ? `${libelle} : ` : ""}${valeur} sur ${max}`}>
      <div className="h-2.5 w-24 overflow-hidden rounded-full bg-gris">
        <div className={`h-full rounded-full ${couleur}`} style={{ width: `${part * 100}%` }} />
      </div>
      <span className="text-sm font-bold tabular-nums">{valeur}<span className="font-normal text-texte">/{max}</span></span>
    </div>
  );
}
