"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icone, type NomIcone } from "@/components/icone";
import { ilYA, nouvelles, titreOnglet, type Notification } from "@/lib/notifications";

const INTERVALLE_MS = 30_000;
const STYLE: Record<Notification["type"], { icone: NomIcone; couleur: string; libelle: string }> = {
  pret: { icone: "coche", couleur: "bg-emerald-100 text-emerald-700", libelle: "Prêt" },
  echec: { icone: "alerte", couleur: "bg-rose/50 text-framboise-fonce", libelle: "Échec" },
  info: { icone: "info", couleur: "bg-bleu/10 text-bleu", libelle: "Information" },
};

export function PictoNotification({ type }: { type: Notification["type"] }) {
  const s = STYLE[type];
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${s.couleur}`} title={s.libelle}>
      <Icone nom={s.icone} className="h-4 w-4" />
    </span>
  );
}

/**
 * Centre de notifications (cloche de la barre du haut) : nombre de non lues, panneau des
 * dernières, lien direct vers ce qui est prêt. Relu toutes les 30 secondes et au retour sur
 * l'onglet ; une nouvelle notification s'affiche aussi en bas de l'écran, et dans le système
 * si l'utilisateur a activé les alertes du navigateur.
 */
export function CentreNotifications() {
  const router = useRouter();
  const [liste, setListe] = useState<Notification[]>([]);
  const [nonLues, setNonLues] = useState(0);
  const [maintenant, setMaintenant] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "absente">("absente");
  const connues = useRef<Set<string> | null>(null);
  const racine = useRef<HTMLDivElement>(null);

  const charger = useCallback(async () => {
    const r = await fetch("/api/notifications", { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const d = (await r.json()) as { notifications: Notification[]; nonLues: number };
    setListe(d.notifications);
    setNonLues(d.nonLues);
    setMaintenant(Date.now());
    if (connues.current) {
      const arrivees = nouvelles(connues.current, d.notifications);
      if (arrivees.length) {
        setToasts((t) => [...arrivees, ...t].slice(0, 3));
        if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
          for (const n of arrivees.slice(0, 3)) {
            const alerte = new Notification(`ESME Forge : ${n.titre}`, { body: n.message, tag: n.id, icon: "/logo-esme-exed.png" });
            alerte.onclick = () => { window.focus(); if (n.lien) router.push(n.lien); };
          }
        }
      }
    }
    connues.current = new Set(d.notifications.map((n) => n.id));
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- premier chargement, puis relecture régulière
    void charger();
    if ("Notification" in window) setPermission(Notification.permission);
    const minuterie = setInterval(() => void charger(), INTERVALLE_MS);
    const retour = () => { if (!document.hidden) void charger(); };
    document.addEventListener("visibilitychange", retour);
    return () => { clearInterval(minuterie); document.removeEventListener("visibilitychange", retour); };
  }, [charger]);

  useEffect(() => { document.title = titreOnglet(document.title, nonLues); }, [nonLues, liste]);

  useEffect(() => {
    if (!toasts.length) return;
    const minuterie = setTimeout(() => setToasts((t) => t.slice(0, -1)), 9000);
    return () => clearTimeout(minuterie);
  }, [toasts]);

  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => { if (!racine.current?.contains(e.target as Node)) setOuvert(false); };
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => { document.removeEventListener("mousedown", dehors); document.removeEventListener("keydown", echap); };
  }, [ouvert]);

  const marquer = async (ids?: string[]) => {
    const quand = new Date().toISOString();
    setListe((l) => l.map((n) => (!ids || ids.includes(n.id) ? { ...n, lue_le: n.lue_le ?? quand } : n)));
    setNonLues((c) => (ids ? Math.max(0, c - liste.filter((n) => ids.includes(n.id) && !n.lue_le).length) : 0));
    await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(ids ? { ids } : {}) });
  };

  const ouvrir = async (n: Notification) => {
    setOuvert(false);
    setToasts((t) => t.filter((x) => x.id !== n.id));
    if (!n.lue_le) await marquer([n.id]);
    if (n.lien) router.push(n.lien);
  };

  const activerAlertes = async () => {
    if (!("Notification" in window)) return;
    setPermission(await Notification.requestPermission());
  };

  return (
    <div ref={racine} className="relative">
      <button
        type="button" onClick={() => setOuvert((o) => !o)} aria-expanded={ouvert} aria-haspopup="dialog"
        aria-label={nonLues ? `Notifications : ${nonLues} non lue${nonLues > 1 ? "s" : ""}` : "Notifications"}
        className={`relative grid h-10 w-10 place-items-center rounded-xl border border-white/80 bg-white/70 text-bleu shadow-sm hover:border-bleu/40 hover:bg-white hover:shadow-[0_0_0_4px_rgba(23,66,144,0.08),0_0_20px_-6px_rgba(23,66,144,0.4)] ${nonLues ? "cloche-active" : ""}`}
      >
        <Icone nom="cloche" className="h-5 w-5" />
        {nonLues > 0 && (
          <span data-testid="compteur-notifications" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-framboise px-1 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(230,0,126,0.55)]">
            {nonLues > 99 ? "99+" : nonLues}
          </span>
        )}
      </button>

      {ouvert && (
        <div role="dialog" aria-label="Centre de notifications" className="absolute right-0 top-full z-50 mt-3 w-[26rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl bg-white/95 shadow-2xl shadow-nuit/25 ring-1 ring-gris backdrop-blur-xl animate-apparition">
          <div className="flex items-center justify-between gap-3 border-b border-gris px-4 py-3">
            <p className="font-extrabold text-nuit">Notifications{nonLues ? <span className="ml-2 rounded-full bg-framboise/10 px-2 py-0.5 text-xs text-framboise-fonce">{nonLues} non lue{nonLues > 1 ? "s" : ""}</span> : null}</p>
            {nonLues > 0 && <button type="button" onClick={() => void marquer()} className="text-sm font-semibold text-bleu hover:underline">Tout marquer comme lu</button>}
          </div>
          <ul className="max-h-[60vh] divide-y divide-gris/70 overflow-y-auto">
            {liste.length === 0 && (
              <li className="px-4 py-10 text-center text-sm text-texte">
                Aucune notification pour l’instant.<br />Vous serez prévenu ici quand un support, des exercices ou une newsletter seront prêts.
              </li>
            )}
            {liste.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => void ouvrir(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-creme ${n.lue_le ? "" : "bg-bleu/[0.04]"}`}>
                  <PictoNotification type={n.type} />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm ${n.lue_le ? "font-semibold text-nuit/80" : "font-bold text-nuit"}`}>{n.titre}</span>
                    {n.message && <span className="line-clamp-2 block text-sm text-texte">{n.message}</span>}
                    <span className="mt-0.5 block text-xs text-texte/80">{ilYA(n.created_at, maintenant)}</span>
                  </span>
                  {!n.lue_le && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-framboise shadow-[0_0_8px_rgba(230,0,126,0.6)]" aria-label="Non lue" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gris bg-creme/60 px-4 py-3 text-sm">
            <Link href="/notifications" onClick={() => setOuvert(false)} className="font-semibold text-bleu hover:underline">Voir toutes les notifications</Link>
            {permission === "default" && (
              <button type="button" onClick={() => void activerAlertes()} className="font-semibold text-nuit hover:text-bleu">Être alerté même hors de l’onglet</button>
            )}
            {permission === "denied" && <span className="text-xs text-texte">Alertes du navigateur bloquées</span>}
          </div>
        </div>
      )}

      {maintenant > 0 && createPortal(<div className="pointer-events-none fixed bottom-6 right-6 z-[60] flex w-96 max-w-[calc(100vw-3rem)] flex-col gap-3" aria-live="polite">
        {toasts.map((n) => (
          <div key={n.id} role="status" className="pointer-events-auto flex items-start gap-3 rounded-2xl bg-white/95 p-4 shadow-2xl shadow-nuit/25 ring-1 ring-gris backdrop-blur-xl animate-apparition">
            <PictoNotification type={n.type} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-nuit">{n.titre}</p>
              {n.message && <p className="line-clamp-2 text-sm text-texte">{n.message}</p>}
              {n.lien && <button type="button" onClick={() => void ouvrir(n)} className="mt-1 text-sm font-bold text-bleu hover:underline">Ouvrir</button>}
            </div>
            <button type="button" onClick={() => setToasts((t) => t.filter((x) => x.id !== n.id))} aria-label="Fermer" className="text-texte hover:text-nuit">×</button>
          </div>
        ))}
      </div>, document.body)}
    </div>
  );
}
