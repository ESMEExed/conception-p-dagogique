import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { FicheCatalogue } from "@/components/fiche-catalogue";

const bouton = "rounded-full px-5 py-2.5 font-bold";

export default async function PageProgramme({ params }: PageProps<"/programmes/[id]">) {
  await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p) notFound();

  const titre = p.fiche?.titre ?? "Programme";
  const bloquantes = p.generation?.alertes.filter((a) => a.niveau === "bloquant") ?? [];
  const attentions = p.generation?.alertes.filter((a) => a.niveau === "attention") ?? [];

  return (
    <>
      <EnTete
        titre={p.ref ? `${p.ref}` : "Programme"}
        sousTitre={titre}
        actions={
          p.fiche && (
            <div className="flex flex-wrap gap-2">
              <a href={`/api/programmes/${p.id}/pdf`} className={`${bouton} bg-bleu text-white hover:bg-nuit`}>Exporter en PDF</a>
              <a href={`/api/programmes/${p.id}/docx`} className={`${bouton} bg-framboise text-nuit hover:bg-rose`}>Exporter en Word</a>
              <Link href={`/impression/programmes/${p.id}`} target="_blank" className={`${bouton} border-2 border-bleu text-bleu`}>Aperçu impression</Link>
            </div>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille>
        {p.fiche && <Pastille ton="prune">Catalogue {p.fiche.catalogue}</Pastille>}
        {p.fiche?.dispositifs.map((d) => <Pastille key={d} ton="gris">{d.replace("_", " / ").toUpperCase()}</Pastille>)}
      </div>

      {!p.fiche ? (
        <Carte><p>Ce programme n’a pas encore de fiche rédigée.</p></Carte>
      ) : (
        <div className="grid gap-6 2xl:grid-cols-[820px_1fr]">
          <div className="overflow-x-auto rounded-2xl bg-gris/50 p-3">
            <div className="shadow-lg"><FicheCatalogue fiche={p.fiche} reference={p.ref} sousThematique={p.sousThematique} couleurs={p.couleurs} mentions={p.mentions} /></div>
          </div>
          <div className="space-y-6">
            {p.generation && (
              <Carte className={bloquantes.length ? "border-l-8 border-framboise-fonce" : "border-l-8 border-bleu"}>
                <h2 className="text-lg font-extrabold text-bleu">Contrôle des règles ESME</h2>
                {!p.generation.alertes.length && <p className="mt-2">Aucune anomalie détectée.</p>}
                <ul className="mt-2 space-y-1.5" data-testid="alertes">
                  {[...bloquantes, ...attentions].map((a, i) => (
                    <li key={i} className="flex gap-2">
                      <span className={a.niveau === "bloquant" ? "font-extrabold text-framboise-fonce" : "font-extrabold text-bleu"}>
                        {a.niveau === "bloquant" ? "À corriger" : "À vérifier"}
                      </span>
                      {a.message}
                    </li>
                  ))}
                </ul>
              </Carte>
            )}
            {p.fiche.note_conception && (
              <Carte>
                <h2 className="text-lg font-extrabold text-bleu">Note de conception</h2>
                <p className="mt-2 whitespace-pre-line">{p.fiche.note_conception}</p>
                <p className="mt-2 text-sm text-texte">Note interne, non publiée.</p>
              </Carte>
            )}
            {p.generation && (
              <Carte>
                <h2 className="text-lg font-extrabold text-bleu">Génération</h2>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="font-semibold">Idée de départ</dt><dd>{p.generation.idee}</dd>
                  <dt className="font-semibold">Modèle</dt><dd>{p.generation.modele}</dd>
                  <dt className="font-semibold">Jetons</dt>
                  <dd>
                    {p.generation.usage.entree ?? 0} en entrée, {p.generation.usage.sortie ?? 0} en sortie ;
                    cache : {p.generation.usage.cache_lu ?? 0} relus, {p.generation.usage.cache_ecrit ?? 0} écrits
                  </dd>
                </dl>
              </Carte>
            )}
          </div>
        </div>
      )}
    </>
  );
}
