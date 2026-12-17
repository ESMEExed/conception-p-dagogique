/** Benchmark du cadrage : formations concurrentes, avec des liens réellement consultés. */
import { normaliserUrl, urlValide } from "@/lib/veille/regles";

export type FormationConcurrente = { nom: string; organisme: string; lien: string; format: string; a_retenir: string; manuel?: boolean };

/** Nombre minimum de formations à comparer (section 8). */
export const BENCHMARK_MIN = 5;

/**
 * Ne garde que les formations dont le lien est valide et, si la liste est fournie, fait partie
 * des pages consultées par la recherche (un lien reconstruit de mémoire est écarté).
 * Une même page n'apparaît qu'une fois.
 */
export function filtrerBenchmark(formations: readonly FormationConcurrente[], consultees?: Set<string>) {
  const retenues: FormationConcurrente[] = [];
  const vus = new Set<string>();
  let ecartees = 0;
  for (const f of formations) {
    const u = urlValide(f.lien);
    const cle = u ? normaliserUrl(u) : null;
    if (!u || !cle || vus.has(cle) || (consultees && !consultees.has(cle))) { ecartees++; continue; }
    vus.add(cle);
    retenues.push({ nom: f.nom.trim(), organisme: f.organisme.trim(), lien: u, format: f.format.trim(), a_retenir: f.a_retenir.trim() });
  }
  return { retenues, ecartees };
}
