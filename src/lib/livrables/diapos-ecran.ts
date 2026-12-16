/** Une diapositive affichable à l'écran (support généré ou fichier déposé lu en texte). */
export type DiapoEcran = {
  genre: "couverture" | "intercalaire" | "contenu" | "cloture";
  titre: string;
  surtitre?: string;
  points?: string[];
  colonne_droite?: string[];
  intitules_colonnes?: string[];
  a_retenir?: string;
  notes?: string;
  type?: string;
};

type DiapoSupport = { type: string; titre: string; points: string[]; colonne_droite: string[]; intitules_colonnes: string[]; a_retenir: string; duree_minutes: number; notes: string };
type Partie = { titre: string; objectifs: string[]; diapositives: DiapoSupport[] };

const LIBELLE_TYPE: Record<string, string> = {
  etapes: "Démarche", comparaison: "Comparaison", exemple: "Cas concret", chiffres: "Repères chiffrés", activite: "Activité", synthese: "À retenir",
};

/** Même découpage que le PowerPoint : couverture, sommaire, intercalaire par module, contenus, clôture. */
export function diaposDuSupport(titre: string, reference: string | null, parties: Partie[]): DiapoEcran[] {
  const d: DiapoEcran[] = [
    { genre: "couverture", titre, surtitre: reference ? `${reference} · Support de cours` : "Support de cours" },
    { genre: "contenu", titre: "Sommaire", points: parties.map((p, i) => `Module ${i + 1} : ${p.titre}`) },
  ];
  parties.forEach((p, i) => {
    d.push({ genre: "intercalaire", titre: p.titre, surtitre: `Module ${i + 1}`, points: p.objectifs });
    for (const s of p.diapositives) {
      d.push({
        genre: "contenu", titre: s.titre, type: s.type,
        surtitre: s.type === "activite" && s.duree_minutes ? `Activité · ${s.duree_minutes} min` : LIBELLE_TYPE[s.type],
        points: s.points, colonne_droite: s.colonne_droite, intitules_colonnes: s.intitules_colonnes, a_retenir: s.a_retenir, notes: s.notes,
      });
    }
  });
  d.push({ genre: "cloture", titre: "Merci de votre attention", surtitre: "ESME Executive Education" });
  return d;
}

