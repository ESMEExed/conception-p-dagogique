import type { Activite } from "@/lib/elearning/activites";
import { HAUTEUR_BOITE, LARGEUR_BOITE, dispositionGraphe } from "@/lib/elearning/editeur";

const COULEURS: Record<string, { fond: string; bord: string; texte: string; nom: string }> = {
  depart: { fond: "#e8eef8", bord: "#1f3c88", texte: "#0d1b3e", nom: "départ" },
  ok: { fond: "#ffffff", bord: "#9aa7c7", texte: "#0d1b3e", nom: "situation" },
  impasse: { fond: "#fde7ef", bord: "#c2185b", texte: "#7a0e3a", nom: "impasse : aucune fin atteignable" },
  inatteignable: { fond: "#f3f3f3", bord: "#c2185b", texte: "#7a0e3a", nom: "jamais atteinte" },
  reussite: { fond: "#e6f4ea", bord: "#2e7d32", texte: "#1b5e20", nom: "fin réussie" },
  echec: { fond: "#fff4e5", bord: "#b26a00", texte: "#6d4100", nom: "fin à revoir" },
};

/**
 * Vue graphique d'un scénario à embranchements : situations en colonnes depuis le départ,
 * flèches des choix, fins ; impasses, situations jamais atteintes et choix qui mènent nulle
 * part en framboise. Une liste texte donne la même information aux lecteurs d'écran.
 */
export function GrapheBranches({ activite }: { activite: Extract<Activite, { genre: "branches" }> }) {
  const g = dispositionGraphe(activite);
  const alertes = g.boites.filter((b) => b.etat === "impasse" || b.etat === "inatteignable");
  const perdus = g.liens.filter((l) => l.inconnu);
  return (
    <figure>
      <div className="overflow-x-auto rounded-xl border border-gris bg-white p-2">
        <svg width={g.largeur + 60} height={g.hauteur} role="img" aria-labelledby="graphe-titre" className="block">
          <title id="graphe-titre">Graphe du scénario : {g.boites.length} étapes, {g.liens.length} choix</title>
          <defs>
            <marker id="fleche" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#6b7aa1" />
            </marker>
            <marker id="fleche-ko" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#c2185b" />
            </marker>
          </defs>
          {g.liens.map((l, i) => {
            const mx = (l.x1 + l.x2) / 2;
            return (
              <path
                key={i}
                d={l.boucle ? `M${l.x1},${l.y1} C${l.x1},${l.y1 - 34} ${l.x2},${l.y2 - 34} ${l.x2},${l.y2}` : `M${l.x1},${l.y1} C${mx},${l.y1} ${mx},${l.y2} ${l.x2},${l.y2}`}
                fill="none"
                stroke={l.inconnu ? "#c2185b" : "#6b7aa1"}
                strokeWidth={1.5}
                strokeDasharray={l.inconnu ? "5 4" : undefined}
                markerEnd={`url(#${l.inconnu ? "fleche-ko" : "fleche"})`}
              />
            );
          })}
          {g.boites.map((b) => {
            const c = COULEURS[b.etat];
            return (
              <g key={b.id}>
                <rect x={b.x} y={b.y} width={LARGEUR_BOITE} height={HAUTEUR_BOITE} rx={b.type === "fin" ? 28 : 10} fill={c.fond} stroke={c.bord} strokeWidth={b.etat === "impasse" || b.etat === "inatteignable" ? 2.5 : 1.5} />
                <foreignObject x={b.x + 6} y={b.y + 4} width={LARGEUR_BOITE - 12} height={HAUTEUR_BOITE - 8}>
                  <div style={{ fontSize: 11, lineHeight: "14px", color: c.texte, overflow: "hidden", height: HAUTEUR_BOITE - 8 }}>
                    <strong>{b.id}</strong> {b.libelle}
                  </div>
                </foreignObject>
              </g>
            );
          })}
        </svg>
      </div>
      <figcaption className="mt-2 flex flex-wrap gap-3 text-xs text-texte">
        {Object.entries(COULEURS).map(([k, c]) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm border" style={{ background: c.fond, borderColor: c.bord }} /> {c.nom}
          </span>
        ))}
      </figcaption>
      {(alertes.length > 0 || perdus.length > 0) && (
        <ul role="alert" className="mt-2 list-disc pl-5 text-sm font-semibold text-framboise-fonce">
          {alertes.map((b) => <li key={b.id}>{b.id} : {b.etat === "impasse" ? "impasse, aucune fin n’est atteignable depuis cette situation" : "situation jamais atteinte depuis le départ"}.</li>)}
          {perdus.map((l, i) => <li key={i}>Le choix « {l.texte} » de {l.de} mène à « {l.vers || "rien"} », qui n’existe pas.</li>)}
        </ul>
      )}
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer font-semibold text-bleu">Le scénario en liste</summary>
        <ul className="mt-1 space-y-1 pl-4">
          {activite.noeuds.map((n) => (
            <li key={n.id}>
              <strong>{n.id}</strong> : {n.choix.map((c) => `« ${c.texte} » → ${c.vers}`).join(" ; ") || "aucun choix"}
            </li>
          ))}
        </ul>
      </details>
    </figure>
  );
}
