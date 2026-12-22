import { PageLivrable } from "@/components/formation/page-livrable";
import { AssistantApprenants } from "@/components/formation/assistant-apprenants";
import type { Memo, PartieSupport } from "@/lib/livrables/schemas";

// La génération démarre en arrière-plan depuis cette page.
export const maxDuration = 300;

const TYPES: Record<string, string> = {
  contenu: "Notion", etapes: "Étapes", comparaison: "Comparaison", exemple: "Cas de terrain", chiffres: "Repères chiffrés", activite: "Activité", synthese: "Synthèse",
};

export default async function PageSupport({ params }: PageProps<"/programmes/[id]/support">) {
  const { id } = await params;
  return (
    <PageLivrable
      id={id}
      rubrique="support"
      bas={<AssistantApprenants id={id} />}
      titre="Support de cours"
      libelle="Support de cours"
      types={["support", "memo"]}
      presentation="Une présentation PowerPoint au format ESME (couverture, programme, un intercalaire par module, notions, schémas d’étapes, cas de terrain, activités, synthèses, notes du formateur) et une fiche mémo à remettre aux participants. La longueur suit la durée de chaque module du déroulé."
      estimation={(plan) => `Environ ${plan.reduce((s, m) => s + m.cible, 0)} diapositives pour ${plan.reduce((s, m) => s + m.duree_heures, 0).toLocaleString("fr-FR")} h de formation (${plan.length} module${plan.length > 1 ? "s" : ""}).`}
      telechargements={(l) => {
        const parties = (l.support?.parties ?? []) as PartieSupport[];
        const n = parties.reduce((s, x) => s + x.diapositives.length, 0) + parties.length + 3;
        return [
          { type: "support", libelle: "Présentation PowerPoint", detail: `${n} diapositives avec notes du formateur`, format: "PowerPoint" },
          { type: "memo", libelle: "Fiche mémo", detail: "PDF au graphisme ESME, à remettre aux participants", format: "PDF" },
          { type: "memo", libelle: "Fiche mémo (modifiable)", detail: `Word : ${(l.memo?.parties[0] as Memo | undefined)?.rubriques.length ?? 0} rubriques, méthode, pièges, glossaire`, format: "Word" },
        ];
      }}
      apercu={(l) => (
        <div className="space-y-3">
          {((l.support?.parties ?? []) as PartieSupport[]).map((m, i) => (
            <details key={i} className="group rounded-xl bg-creme px-4 py-3" open={i === 0}>
              <summary className="flex cursor-pointer items-center gap-3 font-bold text-nuit">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-framboise text-sm text-white">{i + 1}</span>
                {m.titre}
                <span className="ml-auto text-sm font-semibold text-texte">{m.diapositives.length} diapositives</span>
              </summary>
              <ol className="mt-3 grid gap-1.5 2xl:grid-cols-2">
                {m.diapositives.map((d, j) => (
                  <li key={j} className="flex items-baseline gap-2 rounded-lg bg-white px-3 py-1.5 text-sm">
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${d.type === "activite" ? "bg-framboise text-white" : d.type === "synthese" ? "bg-bleu text-white" : "bg-gris/60 text-nuit"}`}>{TYPES[d.type]}</span>
                    <span>{d.titre}</span>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      )}
    />
  );
}
