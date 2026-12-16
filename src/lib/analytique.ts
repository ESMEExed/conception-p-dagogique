/** Calculs du tableau de bord : séries hebdomadaires et répartitions (fonctions pures, testées). */

const JOUR = 86_400_000;

/** Lundi 00:00 UTC de la semaine d'une date. */
export function debutSemaine(d: Date): Date {
  const j = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const decalage = (j.getUTCDay() + 6) % 7;
  return new Date(j.getTime() - decalage * JOUR);
}

/** Date ISO du début de la plus ancienne des `n` dernières semaines. */
export function depuisSemaines(n: number, maintenant = new Date()): string {
  return new Date(debutSemaine(maintenant).getTime() - (n - 1) * 7 * JOUR).toISOString();
}

/** Nombre d'éléments créés par semaine, sur les `n` dernières semaines (la plus ancienne en premier). */
export function parSemaine(dates: (string | Date)[], n: number, maintenant = new Date()): { debut: Date; n: number }[] {
  const fin = debutSemaine(maintenant).getTime();
  const semaines = Array.from({ length: n }, (_, i) => ({ debut: new Date(fin - (n - 1 - i) * 7 * JOUR), n: 0 }));
  const premiere = semaines[0]?.debut.getTime() ?? fin;
  for (const d of dates) {
    const t = debutSemaine(new Date(d)).getTime();
    if (t < premiere || t > fin) continue;
    semaines[Math.round((t - premiere) / (7 * JOUR))].n += 1;
  }
  return semaines;
}

/** Évolution en % entre les deux dernières moitiés d'une série (null si rien avant). */
export function tendance(serie: number[]): number | null {
  const m = Math.floor(serie.length / 2);
  const avant = serie.slice(0, m).reduce((a, b) => a + b, 0);
  const apres = serie.slice(m).reduce((a, b) => a + b, 0);
  if (!avant) return null;
  return Math.round(((apres - avant) / avant) * 100);
}

/** Répartition par clé, triée par effectif décroissant, limitée à `max` (le reste en « Autres »). */
export function repartition<T>(items: T[], cle: (t: T) => string, max = 6): { cle: string; n: number }[] {
  const compte = new Map<string, number>();
  for (const i of items) compte.set(cle(i), (compte.get(cle(i)) ?? 0) + 1);
  const tri = [...compte].map(([c, n]) => ({ cle: c, n })).sort((a, b) => b.n - a.n || a.cle.localeCompare(b.cle));
  if (tri.length <= max) return tri;
  const reste = tri.slice(max - 1).reduce((s, x) => s + x.n, 0);
  return [...tri.slice(0, max - 1), { cle: "Autres", n: reste }];
}

/** Tracé SVG lissé (courbe passant par les points) pour une série, dans une boîte l × h. */
export function trace(serie: number[], l: number, h: number, marge = 4): { ligne: string; aire: string; points: [number, number][] } {
  const max = Math.max(1, ...serie);
  const pas = serie.length > 1 ? (l - 2 * marge) / (serie.length - 1) : 0;
  const pts: [number, number][] = serie.map((v, i) => [marge + i * pas, h - marge - (v / max) * (h - 2 * marge)]);
  if (!pts.length) return { ligne: "", aire: "", points: [] };
  let ligne = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    ligne += ` C${cx.toFixed(1)},${y0.toFixed(1)} ${cx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  const aire = `${ligne} L${pts.at(-1)![0].toFixed(1)},${h} L${pts[0][0].toFixed(1)},${h} Z`;
  return { ligne, aire, points: pts };
}
