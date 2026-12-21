import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { controlerDeroule, dureeModules } from "@/lib/pipeline/controles";
import { chargerDeroule, LIBELLES_ORIGINE } from "@/lib/deroule/deroule";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { DepotFichiers } from "@/components/formation/depot-fichiers";
import { DerouleInteractif } from "@/components/formation/deroule-interactif";
import { Visionneuse } from "@/components/visionneuse";
import { fichiersDeposes } from "@/lib/livrables/fichiers";
import { peutEditer } from "@/lib/edition";
import { estEquipe } from "@/lib/roles";
import { BoutonDetailler, BoutonRevenirAuto } from "./revenir";

// Le détail par l'IA rédige plusieurs blocs : jusqu'à quelques minutes.
export const maxDuration = 300;

const nombre = (n: number) => String(n).replace(".", ",");
const date = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

export default async function PageDeroule({ params }: PageProps<"/programmes/[id]/deroule">) {
  const profil = await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [d, fichiers, editable] = await Promise.all([chargerDeroule(supabase, id), fichiersDeposes(supabase, id, "deroule"), peutEditer(supabase, id)]);
  const equipe = estEquipe(profil.role);
  if (!d) notFound();
  const { fiche, reference: ref, thematique, deroule, origine } = d;
  const heures = heuresDe(fiche.duree_jours);
  const controles = controlerDeroule(deroule, { duree_heures: heures, duree_jours: fiche.duree_jours, nb_objectifs: fiche.objectifs.length, thematique });
  const peutModifier = equipe || editable;

  return (
    <>
      <EnTete
        titre={`Déroulé pédagogique${ref ? ` – ${ref}` : ""}`}
        sousTitre={fiche.titre}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Visionneuse
              libelle={<>👁 Voir le PDF</>}
              titre={`Déroulé pédagogique ${ref ?? ""}`}
              src={`/api/programmes/${id}/deroule?format=pdf&apercu=1`}
              telecharger={`/api/programmes/${id}/deroule?format=pdf`}
            />
            <a href={`/api/programmes/${id}/deroule?format=pdf`} className="rounded-xl bg-framboise px-5 py-2.5 font-bold text-white hover:bg-framboise-fonce">Télécharger (PDF ESME)</a>
            <a href={`/api/programmes/${id}/deroule`} className="rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Télécharger (Excel)</a>
          </div>
        }
      />
      <Carte className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <Pastille ton={origine === "modifie" ? "framboise" : origine === "pipeline" ? "prune" : "gris"}>{LIBELLES_ORIGINE[origine]}</Pastille>
          <p className="text-sm text-texte">
            {fiche.modalite} · {nombre(fiche.duree_jours)} jour(s) · {nombre(heures)} h · total des modules : {nombre(dureeModules(deroule))} h
            {d.majLe && <> · modifié le {date(d.majLe)}</>}
          </p>
          {origine === "modifie" && equipe && <span className="ml-auto"><BoutonRevenirAuto id={id} /></span>}
        </div>
        <p className="mt-3 text-sm">
          {origine === "depart"
            ? "Construit automatiquement à partir de la fiche programme. "
            : origine === "pipeline" ? "Rédigé en détail par la conception guidée. " : ""}
          {peutModifier
            ? "Cliquez sur une séquence pour la consulter en entier, puis tapez-la vous-même ou faites-la reformuler par l’IA. Les exports Excel et PDF, le support de cours et les exercices suivent ce déroulé."
            : "Cliquez sur une séquence pour la consulter en entier."}
        </p>
        {peutModifier && iaConfiguree() && (
          <div className="mt-4 rounded-xl bg-creme/60 p-3">
            <p className="mb-2 text-sm text-texte">
              {origine === "depart"
                ? "Ce déroulé de départ reste général. L’IA peut le détailler : notions enseignées, consignes précises des exercices, sous-objectifs et évaluation, sans changer les horaires ni les durées."
                : "L’IA peut préciser toutes les séquences : notions enseignées, consignes des exercices, sous-objectifs et évaluation, sans changer les horaires ni les durées."}
            </p>
            <BoutonDetailler id={id} origine={origine} />
          </div>
        )}
        {[...controles.erreurs, ...controles.alertes].map((m) => <p key={m} className="mt-2 text-sm font-semibold text-framboise-fonce">{m}</p>)}
        {equipe && (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold text-bleu">Options avancées</summary>
            <p className="mt-2 text-texte">
              La <Link href={`/programmes/${id}/pipeline`} className="font-semibold text-bleu underline">conception guidée en 16 étapes</Link> fait
              rédiger par l’IA un déroulé détaillé et les quiz, étape par étape (analyse du besoin, objectifs, modules, activités…).
            </p>
          </details>
        )}
      </Carte>

      <DerouleInteractif id={id} deroule={deroule} peutModifier={peutModifier} ia={iaConfiguree()} />

      <Carte className="mt-6">
        <DepotFichiers
          id={id}
          rubrique="deroule"
          fichiers={fichiers}
          peutDeposer={peutModifier}
          peutSupprimer={equipe}
          titre="Documents du déroulé"
          aide="Un déroulé déjà prêt (Excel, Word, PDF) peut être déposé ici et marqué « version finale » (étoile)."
          peutMarquerFinal={equipe}
        />
      </Carte>
    </>
  );
}
