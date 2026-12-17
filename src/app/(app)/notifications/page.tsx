import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerNotifications, ilYA } from "@/lib/notifications";
import { Carte, EnTete } from "@/components/ui";
import { PictoNotification } from "@/components/centre-notifications";
import { supprimerLues, toutMarquerLu } from "./actions";

/** Centre de notifications : historique complet (200 dernières), filtre « non lues ». */
export default async function PageNotifications({ searchParams }: PageProps<"/notifications">) {
  await exigerRole();
  const nonLuesSeulement = (await searchParams).filtre === "non-lues";
  const { notifications, nonLues } = await chargerNotifications(await supabaseServeur(), 200, nonLuesSeulement);
  const onglet = (actif: boolean) => `rounded-full px-4 py-2 text-sm font-semibold ${actif ? "bg-bleu text-white" : "border border-gris bg-white text-nuit hover:border-bleu"}`;

  return (
    <>
      <EnTete
        titre="Notifications"
        sousTitre="Tout ce qui est prêt ou a échoué : supports de cours, fiches mémo, exercices, newsletters, veille, conception guidée, formations attribuées."
        actions={
          <div className="flex flex-wrap gap-2">
            {nonLues > 0 && <form action={toutMarquerLu}><button className="rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Tout marquer comme lu</button></form>}
            <form action={supprimerLues}><button className="rounded-xl border-2 border-bleu/20 bg-white px-5 py-2.5 font-bold text-bleu hover:border-bleu">Effacer les notifications lues</button></form>
          </div>
        }
      />
      <div className="mb-4 flex gap-2" role="navigation" aria-label="Filtrer les notifications">
        <Link href="/notifications" className={onglet(!nonLuesSeulement)} aria-current={!nonLuesSeulement ? "page" : undefined}>Toutes</Link>
        <Link href="/notifications?filtre=non-lues" className={onglet(nonLuesSeulement)} aria-current={nonLuesSeulement ? "page" : undefined}>Non lues ({nonLues})</Link>
      </div>
      <Carte className="p-0">
        <ul className="divide-y divide-gris">
          {notifications.length === 0 && <li className="px-5 py-12 text-center text-texte">{nonLuesSeulement ? "Aucune notification non lue." : "Aucune notification pour l’instant."}</li>}
          {notifications.map((n) => (
            <li key={n.id}>
              <Link
                href={`/api/notifications/${n.id}/ouvrir`} prefetch={false}
                className={`flex items-start gap-4 px-5 py-4 hover:bg-creme ${n.lue_le ? "" : "bg-bleu/[0.04]"}`}
              >
                <PictoNotification type={n.type} />
                <span className="min-w-0 flex-1">
                  <span className={`block ${n.lue_le ? "font-semibold text-nuit/80" : "font-bold text-nuit"}`}>{n.titre}</span>
                  {n.message && <span className="block text-sm text-texte">{n.message}</span>}
                </span>
                <span className="shrink-0 text-right text-xs text-texte">
                  {ilYA(n.created_at)}
                  {!n.lue_le && <span className="mt-1 block font-bold text-framboise-fonce">Non lue</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Carte>
    </>
  );
}
