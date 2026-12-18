import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { AllerAFormation, SupprimerFormation } from "./outils-liste";
import { PastillesLivrables } from "@/components/livrables-presents";
import { correspondEtat, estEtatFormation, ETATS_FORMATION } from "@/lib/etat-formation";
import { chargerCouverture, correspondCouverture, estPresence, LIVRABLES, type Livrable, type Presence } from "@/lib/couverture";

type Ligne = {
  id: string;
  ref: string | null;
  titre: string;
  statut: string;
  duree_jours: number | null;
  modalite: string;
  dispositifs: string[];
  thematiques: { libelle: string; famille: string; familles: { libelle: string; couleur_bandeau: string } } | null;
};

const champ = "rounded-xl border border-gris bg-white px-3 py-2";
const sansAccent = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default async function PageFormations({ searchParams }: PageProps<"/programmes">) {
  const profil = await exigerRole();
  const filtres = await searchParams;
  const un = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const type = un(filtres.type);
  const domaine = un(filtres.domaine);
  const q = un(filtres.q).trim();
  const etatDemande = un(filtres.etat);
  const etat = estEtatFormation(etatDemande) ? etatDemande : "";
  // Livrables : « avec » ou « sans » (déroulé, support, fiche mémo, exercices…)
  const parLivrable: Partial<Record<Livrable, Presence>> = {};
  for (const [l] of LIVRABLES) {
    const v = un(filtres[l]);
    if (estPresence(v)) parLivrable[l] = v;
  }

  const supabase = await supabaseServeur();
  const [{ data }, { data: familles }, couverture] = await Promise.all([
    supabase
      .from("programmes")
      .select("id, ref, titre, statut, duree_jours, modalite, dispositifs, thematiques(libelle, famille, familles(libelle, couleur_bandeau))")
      .order("titre"),
    supabase.from("familles").select("code, libelle").order("ordre"),
    chargerCouverture(supabase),
  ]);
  const toutes = (data ?? []) as unknown as Ligne[];
  const formations = toutes.filter(
    (f) =>
      correspondEtat(f.statut, etat) &&
      (!type || f.dispositifs.includes(type)) &&
      (!domaine || f.thematiques?.famille === domaine) &&
      (!q || sansAccent(`${f.ref ?? ""} ${f.titre}`).includes(sansAccent(q))) &&
      correspondCouverture(couverture, f.id, parLivrable),
  );
  const equipe = estEquipe(profil.role);
  const filtre = Boolean(etat || type || domaine || q || Object.keys(parLivrable).length);
  const nombre = (e: (typeof ETATS_FORMATION)[number][0]) => toutes.filter((f) => correspondEtat(f.statut, e)).length;

  return (
    <>
      <EnTete
        titre="Formations"
        sousTitre={profil.role === "formateur" ? "Les formations qui vous sont attribuées." : "Toutes les formations, du brouillon à la publication : fiche programme, déroulé, support de cours et exercices."}
        actions={equipe && (
          <div className="flex flex-wrap items-center gap-3">
            <form action="/programmes/export-queoval" className="flex items-center gap-2 rounded-full bg-white py-1 pl-4 pr-1 shadow-sm">
              <label htmlFor="perimetre" className="text-sm font-semibold">Queoval</label>
              <select id="perimetre" name="perimetre" defaultValue="publie" className="rounded-lg border border-gris px-2 py-1 text-sm">
                <option value="publie">Formations publiées</option>
                <option value="valide">Publiées et validées pédagogie</option>
              </select>
              <button className="rounded-xl bg-nuit px-4 py-2 text-sm font-bold text-white hover:bg-bleu">Exporter</button>
            </form>
            <Link href="/reglages/codes" className="rounded-xl border-2 border-bleu/20 bg-white px-5 py-2.5 font-bold text-bleu hover:border-bleu">Codes ESME</Link>
            <Link href="/import" className="rounded-xl border-2 border-bleu/20 bg-white px-5 py-2.5 font-bold text-bleu hover:border-bleu">Importer</Link>
            <Link href="/programmes/nouveau" className="rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Nouvelle formation</Link>
          </div>
        )}
      />

      <Carte className="mb-6">
        <form className="flex flex-wrap items-end gap-x-6 gap-y-4" role="search" aria-label="Rechercher une formation">
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">État</legend>
            <div className="flex gap-1">
              {ETATS_FORMATION.map(([v, l]) => (
                <label key={v} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-gris bg-white px-4 py-2 text-sm font-semibold has-[:checked]:border-bleu has-[:checked]:bg-bleu has-[:checked]:text-white">
                  <input type="radio" name="etat" value={v} defaultChecked={etat === v} className="sr-only" />
                  {l}
                  <span className="text-xs font-normal opacity-75" aria-hidden="true">{nombre(v)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Type</legend>
            <div className="flex gap-1">
              {[["", "Toutes"], ["inter", "Inter"], ["intra", "Intra"]].map(([v, l]) => (
                <label key={v} className="flex cursor-pointer items-center rounded-full border border-gris bg-white px-4 py-2 text-sm font-semibold has-[:checked]:border-bleu has-[:checked]:bg-bleu has-[:checked]:text-white">
                  <input type="radio" name="type" value={v} defaultChecked={type === v} className="sr-only" />
                  {l}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm font-semibold">
            Nom de la formation
            <input type="search" name="q" defaultValue={q} placeholder="Tapez un nom ou une référence" className={`${champ} font-normal`} />
          </label>
          <label className="flex min-w-56 flex-1 flex-col gap-1 text-sm font-semibold">
            Domaine
            <select name="domaine" defaultValue={domaine} className={`${champ} font-normal`}>
              <option value="">Tous les domaines</option>
              {familles?.map((f) => <option key={f.code} value={f.code}>{f.libelle}</option>)}
            </select>
          </label>
          <fieldset className="w-full">
            <legend className="mb-1 text-sm font-semibold">Livrables</legend>
            <div className="flex flex-wrap gap-3">
              {LIVRABLES.map(([l, libelle]) => (
                <label key={l} className="flex flex-col gap-1 text-sm">
                  {libelle}
                  <select name={l} defaultValue={parLivrable[l] ?? ""} className={`${champ} font-normal`}>
                    <option value="">Peu importe</option>
                    <option value="avec">Avec</option>
                    <option value="sans">Sans</option>
                    {l === "deroule" && <option value="retravaille">Retravaillé</option>}
                    {l === "deroule" && <option value="depart">De départ seulement</option>}
                  </select>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-2">
            <button className="rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Filtrer</button>
            {filtre && <Link href="/programmes" className="rounded-full border border-gris px-4 py-2 font-semibold">Effacer</Link>}
          </div>
        </form>
        <div className="mt-4 border-t border-gris pt-4">
          <AllerAFormation formations={toutes.map((f) => ({ id: f.id, libelle: `${f.ref ? `${f.ref} · ` : ""}${f.titre}` }))} />
        </div>
      </Carte>

      <Carte className="p-0">
        <p className="px-5 pt-4 text-sm text-texte" aria-live="polite">
          {formations.length} formation{formations.length > 1 ? "s" : ""}{filtre ? ` sur ${toutes.length}` : ""}
        </p>
        <table className="w-full text-left">
          <thead className="entete-tableau">
            <tr>
              <th className="px-5 py-3">Réf.</th><th>Intitulé</th><th>Type</th><th>Domaine</th><th>Durée</th><th>Statut</th><th>Livrables</th>
              {equipe && <th className="pr-5"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gris">
            {formations.map((f) => {
              const t = f.thematiques;
              const supprimable = equipe && (f.statut !== "publie" || profil.role === "admin");
              return (
                <tr key={f.id}>
                  <td className="px-5 py-3 font-bold text-bleu">{f.ref ?? "—"}</td>
                  <td><Link href={`/programmes/${f.id}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{f.titre}</Link></td>
                  <td className="text-sm">{["inter", "intra"].filter((d) => f.dispositifs.includes(d)).map((d) => (d === "inter" ? "Inter" : "Intra")).join(" / ") || "—"}</td>
                  <td>
                    {t && <span className="inline-flex items-center gap-2 text-sm"><i className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.familles.couleur_bandeau }} />{t.familles.libelle}</span>}
                  </td>
                  <td>{f.duree_jours ? `${f.duree_jours} j` : "—"}</td>
                  <td><Pastille ton={f.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[f.statut as keyof typeof LIBELLES_STATUTS]}</Pastille></td>
                  <td><PastillesLivrables presents={couverture.presents.get(f.id)} retravaille={couverture.retravailles.has(f.id)} /></td>
                  {equipe && <td className="pr-5 text-right">{supprimable && <SupprimerFormation id={f.id} titre={f.titre} />}</td>}
                </tr>
              );
            })}
            {!formations.length && (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-texte">{filtre ? "Aucune formation ne correspond à ces filtres." : "Aucune formation pour l’instant."}</td></tr>
            )}
          </tbody>
        </table>
      </Carte>
    </>
  );
}
