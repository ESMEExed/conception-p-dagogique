import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { criteres, listerIdees } from "@/lib/idees/idees";
import { ENJEUX, STATUTS_IDEE, TONS_STATUT } from "@/lib/idees/referentiel";
import { moyenne } from "@/lib/idees/regles";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { BarreScore } from "./barre-score";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-1.5 text-sm";

export default async function PageIdees({ searchParams }: PageProps<"/idees">) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const sp = await searchParams;
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const filtres = { statut: un(sp.statut), catalogue: un(sp.catalogue), enjeu: un(sp.enjeu), thematique: un(sp.thematique) };
  const supabase = await supabaseServeur();
  const [idees, crit] = await Promise.all([listerIdees(supabase, filtres), criteres(supabase)]);
  const requete = new URLSearchParams(Object.entries(filtres).filter(([, v]) => v) as [string, string][]).toString();
  const notees = idees.filter((i) => i.score_total !== null);
  const generees = un(sp.generees);

  return (
    <>
      <EnTete
        titre="Idées de formation"
        sousTitre="Des pistes dans le périmètre ESME, notées sur 100 selon six critères pondérés, argumentées et reliées à la veille."
        actions={
          <div className="flex flex-wrap gap-3">
            <a href={`/idees/export${requete ? `?${requete}` : ""}`} className="rounded-full bg-rose px-5 py-2.5 font-bold text-nuit hover:bg-framboise">
              Exporter en Excel
            </a>
            {estEquipe(profil.role) && (
              <>
                <Link href="/idees/nouvelle" className="rounded-full border-2 border-bleu px-5 py-2 font-bold text-bleu hover:bg-bleu hover:text-white">
                  Saisir une idée
                </Link>
                <Link href="/idees/generer" className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">
                  Générer des idées
                </Link>
              </>
            )}
          </div>
        }
      />
      {generees && (
        <p role="status" className="mb-6 rounded-xl bg-creme p-4 font-semibold">
          {generees} idée(s) générée(s) et notée(s){Number(un(sp.rejetees)) ? `, dont ${un(sp.rejetees)} rejetée(s) pour thématique hors périmètre` : ""}.
        </p>
      )}

      <form className="mb-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Statut
          <select name="statut" defaultValue={filtres.statut ?? ""} className={champ}>
            <option value="">Tous</option>
            {Object.entries(STATUTS_IDEE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Catalogue
          <select name="catalogue" defaultValue={filtres.catalogue ?? ""} className={champ}>
            <option value="">Socle et niche</option>
            <option value="socle">Socle</option>
            <option value="niche">Niche</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Enjeu
          <select name="enjeu" defaultValue={filtres.enjeu ?? ""} className={champ}>
            <option value="">Tous les enjeux</option>
            {ENJEUX.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
        <button className="rounded-full bg-nuit px-4 py-1.5 text-sm font-bold text-white">Filtrer</button>
        {requete && <Link href="/idees" className="text-sm font-semibold text-bleu underline">Effacer les filtres</Link>}
      </form>

      <Carte className="overflow-x-auto p-0">
        <table className="w-full text-left">
          <thead className="bg-rose/60 text-sm">
            <tr>
              <th className="px-5 py-3">Idée</th><th className="pr-4">Catalogue</th><th className="pr-4">Enjeu</th><th className="pr-4">Thém.</th>
              <th className="w-48">Note /100</th><th className="pr-5">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gris">
            {idees.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="px-5 py-3">
                  <Link href={`/idees/${i.id}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{i.titre}</Link>
                  {i.motif_rejet && <p className="text-sm text-framboise-fonce">{i.motif_rejet}</p>}
                  {i.alerte_plateau && <p className="text-sm font-semibold text-prune">⚠ Plateau technique</p>}
                </td>
                <td className="py-3 pr-4"><Pastille ton={i.catalogue === "niche" ? "prune" : "bleu"}>{i.catalogue === "niche" ? "Niche" : "Socle"}</Pastille></td>
                <td className="py-3 pr-4 text-sm">{i.enjeu}</td>
                <td className="py-3 text-sm font-bold text-bleu">{i.thematique ?? "—"}</td>
                <td className="py-3"><BarreScore valeur={i.score_total} max={100} /></td>
                <td className="py-3 pr-5"><Pastille ton={TONS_STATUT[i.statut]}>{STATUTS_IDEE[i.statut]}</Pastille></td>
              </tr>
            ))}
            {!idees.length && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-texte">Aucune idée{requete ? " pour ces filtres" : " pour l’instant"}.</td></tr>
            )}
          </tbody>
          {notees.length > 1 && (
            <tfoot className="bg-creme text-sm">
              <tr>
                <td className="px-5 py-3 font-bold" colSpan={4}>
                  Moyenne sur {notees.length} idées notées
                  <span className="ml-2 font-normal text-texte">
                    {crit.map((c) => `${c.libelle.split(" ")[0]} ${moyenne(notees.map((i) => i.scores.find((s) => s.critere === c.code)?.note)) ?? "—"}/${c.poids}`).join(" · ")}
                  </span>
                </td>
                <td className="py-3"><BarreScore valeur={moyenne(notees.map((i) => i.score_total))} max={100} /></td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </Carte>
    </>
  );
}
