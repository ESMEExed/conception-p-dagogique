import { trace } from "@/lib/analytique";

/** Graphiques SVG du tableau de bord, rendus côté serveur, aux couleurs ESME. */

export const COULEURS = { bleu: "#174290", framboise: "#eb63a0", lilas: "#a879b4", prune: "#6a2b62", ciel: "#5b8cff" } as const;

/** Mini-courbe d'une tuile d'indicateur. */
export function Sparkline({ serie, couleur = COULEURS.ciel, id }: { serie: number[]; couleur?: string; id: string }) {
  const { ligne, aire } = trace(serie, 120, 36, 2);
  return (
    <svg viewBox="0 0 120 36" className="h-9 w-full overflow-visible" aria-hidden="true" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={couleur} stopOpacity="0.35" />
          <stop offset="1" stopColor={couleur} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={aire} fill={`url(#sp-${id})`} />
      <path d={ligne} fill="none" stroke={couleur} strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="trace-anime" />
    </svg>
  );
}

type Serie = { nom: string; couleur: string; valeurs: number[] };

/** Courbes d'activité hebdomadaire, plusieurs séries, avec axe des semaines et légende. */
export function CourbeActivite({ series, semaines }: { series: Serie[]; semaines: Date[] }) {
  const L = 640, H = 200;
  const max = Math.max(1, ...series.flatMap((s) => s.valeurs));
  const graduations = [0, Math.ceil(max / 2), max];
  const fmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <figure>
      <div className="mb-3 flex flex-wrap gap-4 text-sm" aria-hidden="true">
        {series.map((s) => (
          <span key={s.nom} className="flex items-center gap-2 font-semibold text-texte">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.couleur, boxShadow: `0 0 10px ${s.couleur}` }} />
            {s.nom} <span className="font-extrabold text-nuit">{s.valeurs.reduce((a, b) => a + b, 0)}</span>
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${L} ${H + 24}`} className="w-full" role="img" aria-label={`Activité des ${semaines.length} dernières semaines`}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.nom} id={`aire-${i}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor={s.couleur} stopOpacity="0.28" />
              <stop offset="1" stopColor={s.couleur} stopOpacity="0" />
            </linearGradient>
          ))}
          <filter id="lueur-courbe" x="-10%" y="-30%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="3" result="flou" />
            <feMerge><feMergeNode in="flou" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {graduations.map((g) => {
          const y = H - 4 - (g / max) * (H - 8);
          return (
            <g key={g}>
              <line x1="28" x2={L} y1={y} y2={y} stroke="#174290" strokeOpacity="0.08" strokeDasharray="3 5" />
              <text x="0" y={y + 4} fontSize="11" fill="#3a4468" fillOpacity="0.7">{g}</text>
            </g>
          );
        })}
        <g transform="translate(28 0)">
          {[...series].reverse().map((s) => {
            const i = series.indexOf(s);
            const { ligne, aire, points } = trace(s.valeurs, L - 28, H, 4);
            return (
              <g key={s.nom}>
                <path d={aire} fill={`url(#aire-${i})`} />
                <path d={ligne} fill="none" stroke={s.couleur} strokeWidth="2.5" strokeLinecap="round" filter="url(#lueur-courbe)" className="trace-anime" />
                {points.map(([x, y], j) => (
                  <circle key={j} cx={x} cy={y} r="3.5" fill="white" stroke={s.couleur} strokeWidth="2" className="point-courbe">
                    <title>{`${s.nom} · semaine du ${fmt.format(semaines[j])} : ${s.valeurs[j]}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
          {semaines.map((d, j) => (j % 2 === (semaines.length - 1) % 2 ? (
            <text key={j} x={4 + (j * (L - 28 - 8)) / Math.max(1, semaines.length - 1)} y={H + 18} fontSize="11" textAnchor={j === semaines.length - 1 ? "end" : "middle"} fill="#3a4468" fillOpacity="0.75">{fmt.format(d)}</text>
          ) : null))}
        </g>
      </svg>
      <table className="sr-only">
        <caption>Créations par semaine</caption>
        <thead><tr><th>Semaine du</th>{series.map((s) => <th key={s.nom}>{s.nom}</th>)}</tr></thead>
        <tbody>{semaines.map((d, j) => <tr key={j}><td>{fmt.format(d)}</td>{series.map((s) => <td key={s.nom}>{s.valeurs[j]}</td>)}</tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Anneau de répartition avec total au centre et légende. */
export function Anneau({ parts, total, libelle }: { parts: { nom: string; n: number; couleur: string }[]; total: number; libelle: string }) {
  const R = 52, C = 2 * Math.PI * R;
  const visibles = parts.filter((p) => p.n > 0);
  const longueurs = visibles.map((p) => (total ? (p.n / total) * C : 0));
  const debuts = longueurs.map((_, i) => longueurs.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg viewBox="0 0 140 140" className="h-40 w-40 shrink-0 -rotate-90" role="img" aria-label={`${libelle} : ${parts.map((p) => `${p.nom} ${p.n}`).join(", ")}`}>
        <circle cx="70" cy="70" r={R} fill="none" stroke="#174290" strokeOpacity="0.07" strokeWidth="14" />
        {visibles.map((p, i) => (
          <circle
            key={p.nom} cx="70" cy="70" r={R} fill="none" stroke={p.couleur} strokeWidth="14" strokeLinecap="butt"
            strokeDasharray={`${Math.max(0, longueurs[i] - (visibles.length > 1 ? 2 : 0))} ${C}`} strokeDashoffset={-debuts[i]}
            style={{ filter: `drop-shadow(0 0 4px ${p.couleur}88)` }} className="arc-anime"
          />
        ))}
        <g className="rotate-90" style={{ transformOrigin: "70px 70px" }}>
          <text x="70" y="70" textAnchor="middle" fontSize="28" fontWeight="800" fill="#162259">{total}</text>
          <text x="70" y="88" textAnchor="middle" fontSize="10" fill="#3a4468">{libelle}</text>
        </g>
      </svg>
      <ul className="min-w-40 flex-1 space-y-2 text-sm">
        {parts.map((p) => (
          <li key={p.nom} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: p.couleur, boxShadow: `0 0 8px ${p.couleur}` }} aria-hidden="true" />
            <span className="flex-1 text-texte">{p.nom}</span>
            <span className="font-extrabold text-nuit">{p.n}</span>
            <span className="w-10 text-right text-xs text-texte">{total ? Math.round((p.n / total) * 100) : 0} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barres horizontales (répartition par domaine). */
export function Barres({ lignes }: { lignes: { nom: string; n: number }[] }) {
  const max = Math.max(1, ...lignes.map((l) => l.n));
  return (
    <ul className="space-y-3">
      {lignes.map((l, i) => (
        <li key={l.nom}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-nuit">{l.nom}</span>
            <span className="font-extrabold text-bleu">{l.n}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-bleu/8">
            <div
              className="barre-anime h-full rounded-full bg-gradient-to-r from-bleu to-[#5b8cff] shadow-[0_0_12px_rgba(91,140,255,0.6)]"
              style={{ width: `${Math.max(4, (l.n / max) * 100)}%`, animationDelay: `${i * 80}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
