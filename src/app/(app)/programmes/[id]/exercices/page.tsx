import { PageLivrable } from "@/components/formation/page-livrable";
import type { PartieExercices } from "@/lib/livrables/schemas";

// La génération démarre en arrière-plan depuis cette page.
export const maxDuration = 300;

export default async function PageExercices({ params }: PageProps<"/programmes/[id]/exercices">) {
  const { id } = await params;
  return (
    <PageLivrable
      id={id}
      rubrique="exercices"
      titre="Exercices"
      libelle="Exercices"
      types={["exercices"]}
      presentation="Un livret d’exercices au format ESME : études de cas, mises en situation et exercices d’application tirés du terrain, avec consignes, production attendue, puis corrigés détaillés et critères de réussite pour le formateur. Environ un exercice par heure de formation."
      estimation={(plan) => `Environ ${plan.reduce((s, m) => s + m.cible, 0)} exercices pour ${plan.length} module${plan.length > 1 ? "s" : ""}.`}
      telechargements={(l) => {
        const n = ((l.exercices?.parties ?? []) as PartieExercices[]).reduce((s, x) => s + x.exercices.length, 0);
        return [{ type: "exercices", libelle: "Livret d’exercices et corrigés", detail: `${n} exercices, corrigés réservés au formateur`, format: "Word" }];
      }}
      apercu={(l) => (
        <div className="space-y-3">
          {((l.exercices?.parties ?? []) as PartieExercices[]).map((m, i) => (
            <details key={i} className="rounded-xl bg-creme px-4 py-3" open={i === 0}>
              <summary className="flex cursor-pointer items-center gap-3 font-bold text-nuit">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-framboise text-sm text-white">{i + 1}</span>
                {m.titre}
                <span className="ml-auto text-sm font-semibold text-texte">{m.exercices.length} exercices</span>
              </summary>
              <ul className="mt-3 space-y-2">
                {m.exercices.map((e, j) => (
                  <li key={j} className="rounded-lg bg-white px-3 py-2 text-sm">
                    <span className="font-bold text-nuit">{e.titre}</span>
                    <span className="ml-2 text-texte">{e.type} · {e.duree_minutes} min · {e.organisation}</span>
                    <p className="mt-1 text-texte">{e.objectif}</p>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    />
  );
}
