import type { ReactNode } from "react";

export function EnTete({ titre, sousTitre, actions }: { titre: string; sousTitre?: string; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold text-bleu">{titre}</h1>
        {sousTitre && <p className="mt-1 max-w-3xl text-texte">{sousTitre}</p>}
      </div>
      {actions}
    </header>
  );
}

export function Carte({ children, className = "" }: { children: ReactNode; className?: string }) {
  const fond = /(^|\s)bg-/.test(className) ? "" : "bg-white";
  return <section className={`rounded-2xl p-6 shadow-sm ${fond} ${className}`}>{children}</section>;
}

export function Pastille({ children, ton = "bleu" }: { children: ReactNode; ton?: "bleu" | "framboise" | "gris" | "prune" }) {
  const tons = {
    bleu: "bg-bleu text-white",
    framboise: "bg-framboise text-nuit",
    gris: "bg-gris text-nuit",
    prune: "bg-prune text-white",
  };
  return <span className={`inline-block rounded-full px-3 py-0.5 text-xs font-bold ${tons[ton]}`}>{children}</span>;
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
