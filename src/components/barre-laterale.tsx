"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { EntreeNav, GroupeNav } from "@/lib/roles";
import { Icone, ICONES_NAV } from "@/components/icone";

const GROUPES: GroupeNav[] = ["Pilotage", "Conception", "Diffusion et outils", "Administration"];
const CLE_REPLI = "forge-menu-replie";

export function BarreLaterale({ entrees, nom, role, deconnecter }: {
  entrees: EntreeNav[]; nom: string; role: string; deconnecter: () => Promise<void>;
}) {
  const chemin = usePathname();
  const [replie, setReplie] = useState(false);
  useEffect(() => {
    // Préférence mémorisée dans le navigateur : lue après l'hydratation.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReplie(localStorage.getItem(CLE_REPLI) === "1");
  }, []);
  const basculer = () => {
    setReplie((r) => {
      localStorage.setItem(CLE_REPLI, r ? "0" : "1");
      return !r;
    });
  };
  const initiales = nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase()).join("");

  return (
    <aside
      data-replie={replie ? "oui" : "non"}
      className={`sticky top-3 m-3 mr-0 flex h-[calc(100vh-1.5rem)] shrink-0 flex-col overflow-hidden rounded-3xl bg-gradient-to-b from-nuit via-nuit to-[#0f1a4a] text-white shadow-2xl shadow-nuit/40 ring-1 ring-white/10 transition-[width] duration-300 ${replie ? "w-[76px]" : "w-64"}`}
    >
      {/* Halo de couleur ESME en fond */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-bleu/60 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-24 h-64 w-64 rounded-full bg-prune/50 blur-3xl" />

      <div className="relative flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white shadow-lg shadow-black/20">
          <Image src="/logo-esme-exed.png" alt="" width={26} height={35} />
        </span>
        {!replie && (
          <span className="min-w-0">
            <span className="block text-lg font-extrabold leading-tight">ESME Forge</span>
            <span className="block text-[10px] font-semibold tracking-[0.18em] text-rose">CONCEPTION PÉDAGOGIQUE</span>
          </span>
        )}
      </div>

      <nav aria-label="Navigation principale" className="relative flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-1">
        {GROUPES.map((g) => {
          const liens = entrees.filter((e) => e.groupe === g);
          if (!liens.length) return null;
          return (
            <div key={g} className="flex flex-col gap-0.5">
              {replie
                ? <span aria-hidden="true" className="mx-auto mb-1 h-px w-6 bg-white/15" />
                : <span className="mb-1 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-white/40">{g}</span>}
              {liens.map((e) => {
                const actif = e.href === "/" ? chemin === "/" : chemin.startsWith(e.href);
                return (
                  <Link
                    key={e.href} href={e.href} prefetch aria-current={actif ? "page" : undefined}
                    title={replie ? e.libelle : undefined}
                    aria-label={replie ? e.libelle : undefined}
                    className={`group relative flex items-center gap-3 rounded-xl px-3 py-[7px] text-[15px] font-semibold ${
                      actif ? "bg-gradient-to-r from-bleu/80 to-bleu/10 text-white ring-1 ring-white/15 shadow-[0_0_22px_-6px_rgba(91,140,255,0.75)]" : "text-white/75 hover:translate-x-0.5 hover:bg-white/8 hover:text-white"
                    } ${replie ? "justify-center" : ""}`}
                  >
                    {actif && <span aria-hidden="true" className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-framboise shadow-[0_0_10px_rgba(235,99,160,0.9)]" />}
                    <Icone nom={ICONES_NAV[e.href] ?? "document"} className={`h-5 w-5 ${actif ? "text-white drop-shadow-[0_0_6px_rgba(140,180,255,0.9)]" : "text-white/60 group-hover:text-white"}`} />
                    {!replie && <span className="truncate">{e.libelle}</span>}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="relative border-t border-white/10 px-3 py-2">
        <div className={`flex items-center gap-3 rounded-xl p-2 ${replie ? "justify-center" : ""}`}>
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-framboise to-lilas text-sm font-extrabold text-nuit">
            {initiales || "?"}
          </span>
          {!replie && (
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{nom}</span>
              <span className="block truncate text-xs text-rose">{role}</span>
            </span>
          )}
        </div>
        <div className={`mt-1 flex gap-1 ${replie ? "flex-col items-center" : ""}`}>
          <Link href="/mot-de-passe" title="Changer de mot de passe" aria-label="Changer de mot de passe" className="grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white">
            <Icone nom="cle" className="h-[18px] w-[18px]" />
          </Link>
          <form action={deconnecter}>
            <button title="Se déconnecter" aria-label="Se déconnecter" className="grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white">
              <Icone nom="sortie" className="h-[18px] w-[18px]" />
            </button>
          </form>
          <button
            type="button" onClick={basculer} aria-pressed={replie}
            title={replie ? "Déplier le menu" : "Réduire le menu"} aria-label={replie ? "Déplier le menu" : "Réduire le menu"}
            className={`grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white ${replie ? "" : "ml-auto"}`}
          >
            <Icone nom="replier" className={`h-[18px] w-[18px] transition-transform duration-300 ${replie ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>
    </aside>
  );
}
