import type { ReactNode } from "react";

export function EnTete({ titre, sousTitre, actions }: { titre: string; sousTitre?: string; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="texte-degrade text-3xl font-extrabold tracking-tight">{titre}</h1>
        <span aria-hidden="true" className="mt-2 block h-1 w-14 rounded-full bg-gradient-to-r from-bleu via-framboise to-lilas shadow-[0_0_12px_rgba(91,140,255,0.6)]" />
        {sousTitre && <p className="mt-3 max-w-3xl text-texte">{sousTitre}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  const fond = /(^|\s)bg-/.test(className) ? "border border-white/70 shadow-[0_1px_2px_rgba(22,34,89,0.04),0_8px_24px_-12px_rgba(22,34,89,0.12)]" : "verre";
  return <section className={`rounded-2xl p-6 ${fond} ${className}`}>{children}</section>;
}

export function Pastille({ children, ton = "bleu" }: { children: ReactNode; ton?: "bleu" | "framboise" | "gris" | "prune" }) {
  const tons = {
    bleu: "bg-bleu/10 text-bleu ring-bleu/20",
    framboise: "bg-framboise/15 text-framboise-fonce ring-framboise/30",
    gris: "bg-gris/50 text-nuit ring-gris",
    prune: "bg-prune/10 text-prune ring-prune/20",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset ${tons[ton]}`}>{children}</span>;
}

/** Module prévu à une étape ultérieure du plan. */
export function ModuleAVenir({ etape, description, points }: { etape: number; description: string; points: string[] }) {
  return (
    <Carte className="border-t-8 border-framboise">
      <Pastille ton="framboise">Étape {etape} du plan</Pastille>
      <p className="mt-4 text-lg">{description}</p>
      <ul className="mt-4 space-y-2 text-texte">
        {points.map((p) => (
          <li key={p} className="flex gap-2"><span className="font-extrabold text-framboise">›</span>{p}</li>
        ))}
      </ul>
    </Carte>
  );
}

export const LIBELLES_STATUTS: Record<string, string> = {
  brouillon: "Brouillon",
  revue_formateur: "En revue formateur",
  valide_pedagogie: "Validé pédagogie",
  publie: "Publié",
};
