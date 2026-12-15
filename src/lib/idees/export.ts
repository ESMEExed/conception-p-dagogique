import type { Critere } from "@/lib/scoring";
import { classeurXlsx, lettreColonne, type Cellule } from "@/lib/tableur";
import { LIBELLE_DISPOSITIF, STATUTS_IDEE, type Dispositif, type StatutIdee } from "./referentiel";
import { moyenne } from "./regles";

export type IdeeExport = {
  titre: string;
  objectif?: string;
  statut: StatutIdee;
  catalogue: string;
  enjeu: string;
  secteur: string;
  thematique: string | null;
  public_cible: string;
  dispositifs: Dispositif[];
  duree_indicative: string;
  score_total: number | null;
  alerte_plateau: boolean;
  motif_rejet: string | null;
  arguments: { texte: string }[];
  risques: string[];
  created_at: string;
  scores: { critere: string; note: number }[];
};

/**
 * Export Excel des idées : une ligne par idée, une colonne par critère (note sur son poids),
 * la note /100, et une dernière ligne « Moyenne » (formule AVERAGE et valeur calculée).
 */
export async function ideesVersXlsx(idees: IdeeExport[], criteres: Critere[]): Promise<Uint8Array> {
  const fixes = [
    { titre: "Idée", largeur: 42 },
    { titre: "Objectif", largeur: 48 },
    { titre: "Statut", largeur: 14 },
    { titre: "Catalogue", largeur: 11 },
    { titre: "Enjeu", largeur: 26 },
    { titre: "Secteur", largeur: 22 },
    { titre: "Thématique", largeur: 11 },
    { titre: "Public cible", largeur: 32 },
    { titre: "Dispositifs", largeur: 22 },
    { titre: "Durée indicative", largeur: 14 },
  ];
  const colonnes = [
    ...fixes,
    ...criteres.map((c) => ({ titre: `${c.libelle} (/${c.poids})`, largeur: 16 })),
    { titre: "Note /100", largeur: 11 },
    { titre: "Alerte plateau technique", largeur: 12 },
    { titre: "Motif de rejet", largeur: 30 },
    { titre: "Arguments", largeur: 60 },
    { titre: "Risques", largeur: 45 },
    { titre: "Créée le", largeur: 12 },
  ];

  const lignes: Cellule[][] = idees.map((i) => {
    const note = (code: string) => i.scores.find((s) => s.critere === code)?.note ?? null;
    return [
      i.titre,
      i.objectif ?? "",
      STATUTS_IDEE[i.statut] ?? i.statut,
      i.catalogue === "niche" ? "Niche" : "Socle",
      i.enjeu,
      i.secteur,
      i.thematique ?? "",
      i.public_cible,
      i.dispositifs.map((d) => LIBELLE_DISPOSITIF[d] ?? d).join(", "),
      i.duree_indicative,
      ...criteres.map((c) => note(c.code)),
      i.score_total,
      i.alerte_plateau ? "Oui" : "",
      i.motif_rejet ?? "",
      i.arguments.map((a) => `• ${a.texte}`).join("\n"),
      i.risques.map((r) => `• ${r}`).join("\n"),
      i.created_at.slice(0, 10).split("-").reverse().join("/"),
    ];
  });

  // Ligne de moyennes sous les colonnes de notes (critères + total)
  const debut = fixes.length;
  const fin = debut + criteres.length; // colonne « Note /100 »
  const pied: Cellule[] = colonnes.map((_, c) => {
    if (c === 0) return `Moyenne (${idees.filter((i) => i.score_total !== null).length} idée(s) notée(s))`;
    if (c < debut || c > fin || !idees.length) return null;
    const col = lettreColonne(c);
    return { formule: `IFERROR(ROUND(AVERAGE(${col}2:${col}${idees.length + 1}),1),"")`, valeur: moyenne(lignes.map((l) => l[c] as number | null)) };
  });

  return classeurXlsx({ nom: "Idées", colonnes, lignes, pied });
}
