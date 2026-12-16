import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { controlerDeroule, dureeModules } from "@/lib/pipeline/controles";
import { derouleDeDepart } from "@/lib/pipeline/deroule-depart";
import { ETAPE_DEROULE } from "@/lib/pipeline/etapes";
import { chargerPipeline, sortieExportable } from "@/lib/pipeline/pipeline";
import type { Deroule } from "@/lib/pipeline/schemas";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { DepotFichiers } from "@/components/formation/depot-fichiers";
import { fichiersDeposes } from "@/lib/livrables/fichiers";
import { peutEditer } from "@/lib/edition";
import { estEquipe } from "@/lib/roles";

const nombre = (n: number) => String(n).replace(".", ",");
const COLONNES = [
  "Horaire",
  "Durée (h)",
  "Objectif pédagogique général",
  "Sous-objectifs opérationnels",
  "Méthodes et activités",
  "Contenus abordés",
  "Ressources et moyens",
  "Suivi et évaluation",
];

export default async function PageDeroule({ params }: PageProps<"/programmes/[id]/deroule">) {
  const profil = await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [p, fichiers, editable] = await Promise.all([chargerPipeline(supabase, id), fichiersDeposes(supabase, id, "deroule"), peutEditer(supabase, id)]);
  const equipe = estEquipe(profil.role);
  if (!p?.programme.fiche) notFound();
  const { fiche, ref, thematique } = p.programme;

  const r = sortieExportable<Deroule>(p, ETAPE_DEROULE);
  const pipeline = !("erreur" in r);
  const d = pipeline ? r.sortie : derouleDeDepart(fiche, thematique);
  const heures = heuresDe(fiche.duree_jours);
  const controles = controlerDeroule(d, { duree_heures: heures, duree_jours: fiche.duree_jours, nb_objectifs: fiche.objectifs.length, thematique });

  return (
    <>
      <EnTete
        titre={`Déroulé pédagogique${ref ? ` – ${ref}` : ""}`}
        sousTitre={fiche.titre}
        actions={
          <div className="flex flex-wrap gap-2">
            <a href={`/api/programmes/${id}/deroule?format=pdf`} className="rounded-full bg-framboise px-5 py-2.5 font-bold text-white hover:bg-framboise-fonce">Télécharger (PDF ESME)</a>
            <a href={`/api/programmes/${id}/deroule`} className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Télécharger (Excel)</a>
            {equipe && <Link href={`/programmes/${id}/pipeline`} className="rounded-full border-2 border-bleu px-5 py-2 font-bold text-bleu">Modifier dans le pipeline</Link>}
          </div>
        }
      />
      <Carte className="mb-6">
        <p className="mb-2">
          {pipeline
            ? <><Pastille>Pipeline de conception</Pastille> Déroulé détaillé rédigé à l’étape 15 du pipeline.</>
            : <><Pastille ton="gris">Déroulé de départ</Pastille> Construit automatiquement à partir de la fiche programme : à compléter par le formateur (activités précises, timing fin), ou à remplacer par le déroulé détaillé du <Link href={`/programmes/${id}/pipeline`} className="font-semibold text-bleu underline">pipeline de conception</Link>.</>}
        </p>
        <p className="text-sm text-texte">
          {fiche.modalite} · {nombre(fiche.duree_jours)} jour(s) · {nombre(heures)} h · total des modules : {nombre(dureeModules(d))} h
        </p>
        <p className="mt-2"><span className="font-semibold">Objectif de la formation (stratégique) :</span> {d.objectif_strategique}</p>
        {[...controles.erreurs, ...controles.alertes].map((m) => <p key={m} className="mt-2 text-sm font-semibold text-framboise-fonce">{m}</p>)}
      </Carte>
      <Carte className="mb-6">
        <DepotFichiers
          id={id}
          rubrique="deroule"
          fichiers={fichiers}
          peutDeposer={equipe || editable}
          peutSupprimer={equipe}
          titre="Déroulé retravaillé et documents"
          aide="Pour modifier le déroulé à la main : téléchargez-le en Excel, modifiez-le, puis déposez-le ici. Un déroulé déjà prêt peut être marqué « version finale » (étoile)."
          peutMarquerFinal={equipe}
        />
      </Carte>

      <div className="space-y-6">
        {d.blocs.map((b, i) => (
          <Carte key={i} className="overflow-x-auto">
            <h2 className="mb-3 text-lg font-extrabold text-bleu">{b.titre}</h2>
            <table className="min-w-[1100px] text-left text-sm">
              <thead>
                <tr className="border-b-2 border-gris align-bottom">
                  {COLONNES.map((c) => <th key={c} className="px-2 py-1 font-bold text-nuit">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {b.lignes.map((l, k) => (
                  <tr key={k} className="border-b border-gris align-top">
                    <td className="whitespace-nowrap px-2 py-2">{l.horaire}</td>
                    <td className="px-2 py-2">{l.duree_heures ? nombre(l.duree_heures) : ""}</td>
                    <td className="px-2 py-2 font-semibold">{l.objectif_general}</td>
                    <td className="whitespace-pre-line px-2 py-2">{l.sous_objectifs}</td>
                    <td className="whitespace-pre-line px-2 py-2">{l.methodes}</td>
                    <td className="whitespace-pre-line px-2 py-2">{l.contenus}</td>
                    <td className="whitespace-pre-line px-2 py-2">{l.ressources}</td>
                    <td className="whitespace-pre-line px-2 py-2">{l.evaluation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Carte>
        ))}
      </div>
    </>
  );
}
