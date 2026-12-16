import type { Deroule } from "@/lib/pipeline/schemas";
import { ciblesDiapos, ciblesExercices, type PartiePlan, type TypeLivrable } from "./schemas";

const lignesDe = (t: string) => t.split(/\n|;/).map((x) => x.replace(/^[-•\s]+/, "").trim()).filter(Boolean);
const uniques = (l: string[]) => [...new Set(l)];
const arrondi = (h: number) => Math.round(h * 4) / 4;

/**
 * Plan d'un livrable : une partie par module du déroulé (les blocs J-3, intersession et après
 * ne portent pas de contenu de cours). La fiche mémo couvre toute la formation en une partie.
 */
export function planLivrable(d: Deroule, type: TypeLivrable): PartiePlan[] {
  const modules = d.blocs
    .filter((b) => b.type === "module")
    .map((b) => {
      const heures = arrondi(b.lignes.reduce((s, l) => s + (l.duree_heures || 0), 0));
      return {
        titre: b.titre,
        duree_heures: heures,
        objectifs: uniques(b.lignes.flatMap((l) => [l.objectif_general, ...lignesDe(l.sous_objectifs)]).filter(Boolean)),
        contenus: uniques(b.lignes.flatMap((l) => lignesDe(l.contenus))),
        methodes: uniques(b.lignes.flatMap((l) => lignesDe(l.methodes))),
      };
    })
    .filter((m) => m.duree_heures > 0 || m.contenus.length);
  if (type === "memo") {
    const total = modules.reduce((s, m) => s + m.duree_heures, 0);
    return [{
      titre: "Fiche mémo",
      duree_heures: total,
      objectifs: uniques(modules.flatMap((m) => m.objectifs)),
      contenus: uniques(modules.flatMap((m) => m.contenus)),
      methodes: [],
      cible: 1,
    }];
  }
  return modules.map((m) => ({ ...m, cible: type === "support" ? ciblesDiapos(m.duree_heures) : ciblesExercices(m.duree_heures) }));
}
