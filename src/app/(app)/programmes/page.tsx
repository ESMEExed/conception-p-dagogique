import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";

export default async function PageProgrammes() {
  const profil = await exigerRole();
  const supabase = await supabaseServeur();
  const { data: programmes } = await supabase
    .from("programmes")
    .select("id, ref, titre, statut, duree_jours, modalite, thematiques(libelle, familles(libelle, couleur_bandeau))")
    .order("updated_at", { ascending: false });

  return (
    <>
      <EnTete
        titre="Programmes"
        sousTitre={profil.role === "formateur" ? "Les programmes qui vous sont attribués." : "Le portefeuille de fiches, du brouillon à la publication."}
        actions={estEquipe(profil.role) && (
          <div className="flex flex-wrap items-center gap-3">
            <form action="/programmes/export-queoval" className="flex items-center gap-2 rounded-full bg-white py-1 pl-4 pr-1 shadow-sm">
              <label htmlFor="perimetre" className="text-sm font-semibold">Queoval</label>
              <select id="perimetre" name="perimetre" defaultValue="publie" className="rounded-lg border border-gris px-2 py-1 text-sm">
                <option value="publie">Programmes publiés</option>
                <option value="valide">Publiés et validés pédagogie</option>
              </select>
              <button className="rounded-full bg-nuit px-4 py-2 text-sm font-bold text-white hover:bg-bleu">Exporter</button>
            </form>
            <Link href="/import" className="rounded-full bg-rose px-5 py-2.5 font-bold text-nuit hover:bg-framboise">
              Importer
            </Link>
            <Link href="/programmes/nouveau" className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">
              Nouveau programme
            </Link>
          </div>
        )}
      />
      <Carte className="p-0">
        <table className="w-full text-left">
          <thead className="bg-rose/60 text-sm">
            <tr><th className="px-5 py-3">Réf.</th><th>Intitulé</th><th>Thématique</th><th>Durée</th><th>Modalité</th><th className="pr-5">Statut</th></tr>
          </thead>
          <tbody className="divide-y divide-gris">
            {programmes?.map((p) => {
              const t = p.thematiques as unknown as { libelle: string; familles: { couleur_bandeau: string } } | null;
              return (
                <tr key={p.id}>
                  <td className="px-5 py-3 font-bold text-bleu">{p.ref ?? "—"}</td>
                  <td><Link href={`/programmes/${p.id}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{p.titre}</Link></td>
                  <td>
                    {t && <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: t.familles.couleur_bandeau }} />{t.libelle}</span>}
                  </td>
                  <td>{p.duree_jours ? `${p.duree_jours} j` : "—"}</td>
                  <td>{p.modalite}</td>
                  <td className="pr-5"><Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille></td>
                </tr>
              );
            })}
            {!programmes?.length && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-texte">Aucun programme pour l’instant.</td></tr>
            )}
          </tbody>
        </table>
      </Carte>
    </>
  );
}
