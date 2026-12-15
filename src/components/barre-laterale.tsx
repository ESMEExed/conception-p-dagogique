"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import type { EntreeNav } from "@/lib/roles";

export function BarreLaterale({ entrees, nom, role, deconnecter }: {
  entrees: EntreeNav[]; nom: string; role: string; deconnecter: () => Promise<void>;
}) {
  const chemin = usePathname();
  return (
    <aside className="flex w-64 shrink-0 flex-col bg-nuit text-white">
      <div className="flex items-center gap-3 p-5">
        <span className="rounded-lg bg-white p-1.5"><Image src="/logo-esme-exed.png" alt="" width={33} height={44} /></span>
        <span>
          <span className="block text-lg font-extrabold leading-tight">ESME Forge</span>
          <span className="block text-xs tracking-widest text-rose">CONCEPTION PÉDAGOGIQUE</span>
        </span>
      </div>
      <nav aria-label="Navigation principale" className="flex flex-1 flex-col gap-1 px-3">
        {entrees.map((e) => {
          const actif = e.href === "/" ? chemin === "/" : chemin.startsWith(e.href);
          return (
            <Link
              key={e.href} href={e.href} prefetch aria-current={actif ? "page" : undefined}
              className={`flex items-center justify-between rounded-full px-4 py-2 text-[15px] font-semibold transition ${
                actif ? "bg-framboise text-nuit" : "hover:bg-white/10"}`}
            >
              {e.libelle}
              {e.etape && <span className={`text-[11px] font-normal ${actif ? "text-nuit" : "text-gris/70"}`}>étape {e.etape}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-5">
        <p className="truncate font-semibold">{nom}</p>
        <p className="text-sm text-rose">{role}</p>
        <div className="mt-3 flex flex-col items-start gap-1 text-sm text-gris">
          <Link href="/mot-de-passe" className="underline-offset-4 hover:underline">Changer de mot de passe</Link>
          <form action={deconnecter}>
            <button className="underline-offset-4 hover:underline">Se déconnecter</button>
          </form>
        </div>
      </div>
    </aside>
  );
}
