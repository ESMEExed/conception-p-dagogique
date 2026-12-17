import Link from "next/link";
import { exigerElearning } from "@/lib/elearning/acces";
import { listerElearnings } from "@/lib/elearning/donnees";
import { ETAPES, LIBELLES_ETAPE, LIBELLES_FORMAT, LIBELLES_STATUT, duree, type EtapeElearning } from "@/lib/elearning/regles";
import { Carte, EnTete, Pastille } from "@/components/ui";

const date = (iso: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

export default async function PageElearnings({ searchParams }: PageProps<"/elearning">) {
  const { supabase } = await exigerElearning();
  const { etape } = await searchParams;
  const tous = await listerElearnings(supabase);
  const filtre = typeof etape === "string" && etape ? etape : "";
  const liste = filtre ? tous.filter((e) => e.etape === filtre) : tous;
  const compte = (x: string) => tous.filter((e) => e.etape === x).length;

  return (
    <>
      <EnTete
        titre="E-learning"
        sousTitre="Déclinaisons e-learning des formations, construites à partir de leur déroulé pédagogique, puis exportées en SCORM. Pour en créer une, ouvrez une formation et cliquez sur « Créer l’e-learning »."
      />
      <nav aria-label="Filtrer par étape" className="mb-6 flex flex-wrap gap-2">
        {[["", `Toutes (${tous.length})`] as const, ...[...ETAPES, "exporte" as const].map((x) => [x, `${LIBELLES_ETAPE[x]} (${compte(x)})`] as const)].map(([v, l]) => (
          <Link
            key={v || "toutes"}
            href={v ? `/elearning?etape=${v}` : "/elearning"}
            aria-current={filtre === v ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 text-sm font-bold ${filtre === v ? "bg-bleu text-white" : "bg-white/80 text-nuit ring-1 ring-gris hover:bg-creme"}`}
          >
            {l}
          </Link>
        ))}
      </nav>
      {liste.length === 0 ? (
        <Carte>
          <p className="text-texte">Aucun module e-learning{filtre ? " à cette étape" : " pour l’instant"}.</p>
          <Link href="/programmes" className="mt-3 inline-block font-semibold text-bleu underline">Ouvrir les formations</Link>
        </Carte>
      ) : (
        <Carte className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <caption className="sr-only">Modules e-learning</caption>
            <thead className="bg-creme/70 text-left text-xs uppercase tracking-wider text-texte">
              <tr>
                <th scope="col" className="px-4 py-3">Formation</th>
                <th scope="col" className="px-4 py-3">Format</th>
                <th scope="col" className="px-4 py-3">Étape</th>
                <th scope="col" className="px-4 py-3">Statut</th>
                <th scope="col" className="px-4 py-3">Durée e-learning</th>
                <th scope="col" className="px-4 py-3">Modifié le</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((e) => (
                <tr key={e.id} className="border-t border-gris/60 hover:bg-creme/40">
                  <td className="px-4 py-3">
                    <Link href={`/elearning/${e.id}`} className="font-bold text-bleu hover:underline">{e.ref ? `${e.ref} · ` : ""}{e.titre}</Link>
                  </td>
                  <td className="px-4 py-3">{e.format ? LIBELLES_FORMAT[e.format].titre : <span className="text-texte">À choisir</span>}</td>
                  <td className="px-4 py-3"><Pastille ton="prune">{LIBELLES_ETAPE[e.etape as EtapeElearning]}</Pastille></td>
                  <td className="px-4 py-3"><Pastille ton={e.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUT[e.statut]}</Pastille></td>
                  <td className="px-4 py-3">{e.duree_elearning_min ? duree(e.duree_elearning_min) : "—"}</td>
                  <td className="px-4 py-3 text-texte">{date(e.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Carte>
      )}
    </>
  );
}
