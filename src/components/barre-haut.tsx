"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Icone, ICONES_NAV } from "@/components/icone";
import { chercherFormations, type ResultatFormation } from "@/app/(app)/recherche-actions";
import { LIBELLES_STATUTS } from "@/components/ui";
import { CentreNotifications } from "@/components/centre-notifications";

type Page = { href: string; libelle: string };
type Element = { cle: string; href: string; libelle: string; detail?: string; icone: Parameters<typeof Icone>[0]["nom"] };

const sansAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Barre du haut : recherche rapide (Ctrl K) et raccourcis de création. */
export function BarreHaut({ pages, equipe, iaPrete }: { pages: Page[]; equipe: boolean; iaPrete: boolean }) {
  const [ouverte, setOuverte] = useState(false);

  useEffect(() => {
    const clavier = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOuverte((o) => !o);
      }
    };
    window.addEventListener("keydown", clavier);
    return () => window.removeEventListener("keydown", clavier);
  }, []);

  return (
    <>
    <div className="sticky top-0 z-30 border-b border-white/60 bg-white/45 px-10 py-3 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_8px_30px_-20px_rgba(23,66,144,0.35)]">
      <div className="flex items-center gap-3">
        <button
          type="button" onClick={() => setOuverte(true)}
          className="group flex min-w-0 basis-md shrink items-center gap-3 rounded-xl border border-white/80 bg-white/70 px-4 py-2 text-left text-sm text-texte shadow-sm hover:border-bleu/40 hover:bg-white hover:shadow-[0_0_0_4px_rgba(23,66,144,0.08),0_0_20px_-6px_rgba(23,66,144,0.4)]"
        >
          <Icone nom="recherche" className="h-4 w-4 text-bleu" />
          <span className="flex-1 truncate">Rechercher une formation, une page…</span>
          <kbd className="rounded-md border border-gris bg-creme px-1.5 py-0.5 text-[11px] font-semibold text-texte">Ctrl K</kbd>
        </button>
        <span aria-hidden="true" className="flex-1" />
        <span
          title={iaPrete ? "Claude est branché : les générations sont disponibles." : "Clé API Claude absente : les générations sont indisponibles."}
          className={`hidden items-center gap-2 shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold xl:flex ${iaPrete ? "bg-white/80 text-bleu ring-1 ring-gris" : "bg-rose/40 text-framboise-fonce"}`}
        >
          <span className={`point-pulse h-2 w-2 rounded-full ${iaPrete ? "bg-emerald-500 text-emerald-500" : "bg-framboise-fonce text-framboise-fonce"}`} aria-hidden="true" />
          {iaPrete ? "IA connectée" : "IA non connectée"}
        </span>
        <CentreNotifications />
        {equipe && (
          <div className="flex items-center gap-2">
            <Link href="/idees/generer" className="bouton-ia flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold text-white hover:-translate-y-0.5">
              <Icone nom="etincelle" className="h-4 w-4" />
              Idées par l’IA
            </Link>
            <Link href="/programmes/nouveau" className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white shadow-md shadow-bleu/25 hover:-translate-y-0.5 hover:bg-nuit hover:shadow-lg">
              <Icone nom="plus" className="h-4 w-4" />
              Nouvelle formation
            </Link>
          </div>
        )}
      </div>
    </div>
    {ouverte && <Palette pages={pages} fermer={() => setOuverte(false)} />}
    </>
  );
}

function Palette({ pages, fermer }: { pages: Page[]; fermer: () => void }) {
  const router = useRouter();
  const [texte, setTexte] = useState("");
  const [formations, setFormations] = useState<ResultatFormation[]>([]);
  const [indice, setIndice] = useState(0);
  const [chargement, demarrer] = useTransition();
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => { champ.current?.focus(); }, []);
  useEffect(() => {
    const minuterie = setTimeout(() => {
      demarrer(async () => setFormations(await chercherFormations(texte)));
    }, 180);
    return () => clearTimeout(minuterie);
  }, [texte]);

  const q = sansAccent(texte.trim());
  const elements: Element[] = [
    ...pages.filter((p) => !q || sansAccent(p.libelle).includes(q))
      .map((p) => ({ cle: p.href, href: p.href, libelle: p.libelle, icone: ICONES_NAV[p.href] ?? "document" })),
    ...formations.map((f) => ({
      cle: f.id, href: `/programmes/${f.id}`, libelle: f.titre,
      detail: [f.ref, LIBELLES_STATUTS[f.statut]].filter(Boolean).join(" · "), icone: "formations" as const,
    })),
  ];
  const courant = Math.min(indice, Math.max(elements.length - 1, 0));

  const aller = (href: string) => { fermer(); router.push(href); };
  const clavier = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") fermer();
    else if (e.key === "ArrowDown") { e.preventDefault(); setIndice((courant + 1) % Math.max(elements.length, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndice((courant - 1 + elements.length) % Math.max(elements.length, 1)); }
    else if (e.key === "Enter" && elements[courant]) { e.preventDefault(); aller(elements[courant].href); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-nuit/40 px-4 pt-[12vh] backdrop-blur-sm animate-apparition" onMouseDown={fermer}>
      <div
        role="dialog" aria-modal="true" aria-label="Recherche rapide"
        className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl shadow-nuit/30 ring-1 ring-gris"
        onMouseDown={(e) => e.stopPropagation()} onKeyDown={clavier}
      >
        <div className="flex items-center gap-3 border-b border-gris px-4">
          <Icone nom="recherche" className="h-5 w-5 text-bleu" />
          <input
            ref={champ} value={texte} onChange={(e) => { setTexte(e.target.value); setIndice(0); }}
            placeholder="Formation (référence ou titre), page…" aria-label="Rechercher"
            role="combobox" aria-expanded="true" aria-controls="palette-resultats"
            aria-activedescendant={elements[courant] ? `palette-${elements[courant].cle}` : undefined}
            className="flex-1 bg-transparent py-4 text-base outline-none placeholder:text-texte/60"
            style={{ outline: "none" }}
          />
          {chargement && <span className="h-4 w-4 animate-spin rounded-full border-2 border-gris border-t-framboise" aria-hidden="true" />}
          <kbd className="rounded-md border border-gris px-1.5 py-0.5 text-[11px] text-texte">Échap</kbd>
        </div>
        <ul id="palette-resultats" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {elements.length === 0 && <li className="px-3 py-6 text-center text-sm text-texte">Aucun résultat.</li>}
          {elements.map((el, i) => (
            <li
              key={el.cle} id={`palette-${el.cle}`} role="option" aria-selected={i === courant}
              onMouseEnter={() => setIndice(i)} onClick={() => aller(el.href)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ${i === courant ? "bg-bleu text-white" : "text-nuit"}`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${i === courant ? "bg-white/15" : "bg-creme text-bleu"}`}>
                <Icone nom={el.icone} className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{el.libelle}</span>
                {el.detail && <span className={`block text-xs ${i === courant ? "text-white/75" : "text-texte"}`}>{el.detail}</span>}
              </span>
              {i === courant && <Icone nom="fleche" className="h-4 w-4" />}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
