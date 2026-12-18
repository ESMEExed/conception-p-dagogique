/**
 * Éditeur du module e-learning (étape 5) : règles pures, testées. Changer la forme d'une
 * activité sans perdre son contenu, réorganiser le plan, instantanés de version, disposition du
 * graphe d'un scénario à embranchements, textes d'une activité pour comparer avant / après.
 */
import { grapheBranches, type Activite, type Genre } from "./activites";
import type { ContenuEcran, PointAVerifier, Storyboard } from "./storyboard";

/* ------------------------------------------------------------------ changer de forme */

type ChoixLibre = { texte: string; correct: boolean; feedback: string };

/** Ce qu'une activité contient, quelle que soit sa forme : consigne, choix, autres textes. */
export function matiere(a: Activite): { consigne: string; choix: ChoixLibre[]; points: string[] } {
  switch (a.genre) {
    case "cours":
      return {
        consigne: a.a_retenir,
        choix: [],
        points: [a.introduction, ...a.sections.map((x) => (x.intertitre ? `${x.intertitre} : ${x.texte}` : x.texte)), a.exemple].filter((t) => t.trim()),
      };
    case "qcm":
      return {
        consigne: a.questions[0]?.enonce ?? "",
        choix: a.questions[0]?.choix ?? [],
        points: a.questions.flatMap((q, i) => [i ? q.enonce : "", q.explication]).filter(Boolean),
      };
    case "trous":
      return { consigne: a.consigne, choix: [], points: [a.texte, a.explication].filter(Boolean) };
    case "branches": {
      const depart = a.noeuds.find((n) => n.id === a.depart) ?? a.noeuds[0];
      const reussies = new Set(a.fins.filter((f) => f.reussite).map((f) => f.id));
      return {
        consigne: depart?.situation ?? "",
        choix: (depart?.choix ?? []).map((c) => ({ texte: c.texte, correct: reussies.has(c.vers), feedback: c.feedback })),
        points: a.noeuds.filter((n) => n !== depart).map((n) => n.situation).filter(Boolean),
      };
    }
    case "decisions":
      return {
        consigne: a.etapes[0]?.question ?? "",
        choix: a.etapes[0]?.choix ?? [],
        points: a.dossier.map((d) => d.contenu).filter(Boolean),
      };
    case "erreurs":
      return {
        consigne: a.consigne,
        choix: a.segments.map((s) => ({ texte: s.texte, correct: s.erreur, feedback: s.explication })),
        points: a.segments.map((s) => s.texte),
      };
    case "tri":
      return {
        consigne: a.consigne,
        choix: a.elements.map((e) => ({ texte: e.texte, correct: true, feedback: e.explication })),
        points: a.elements.map((e) => e.texte),
      };
    case "production":
      return { consigne: a.consigne, choix: [], points: [a.modele, a.exemple_expert, ...a.grille.map((g) => g.critere)].filter(Boolean) };
    case "information":
      return { consigne: a.a_retenir, choix: [], points: a.points_cles };
    case "zones":
      return {
        consigne: a.consigne,
        choix: a.questions[0]?.choix ?? [],
        points: a.zones.map((z) => (z.detail ? `${z.libelle} : ${z.detail}` : z.libelle)).filter(Boolean),
      };
    case "curseur":
      return {
        consigne: a.question,
        choix: [],
        points: [a.explication, a.feedback_bas, a.feedback_haut].filter(Boolean),
      };
    case "demonstration":
      return {
        consigne: a.objectif,
        choix: a.etapes.map((e) => ({ texte: e.action, correct: true, feedback: e.pourquoi })),
        points: a.etapes.map((e) => e.action),
      };
    case "synthese":
      return { consigne: a.question_recul, choix: [], points: a.carte.map((c) => (c.lien ? `${c.notion} : ${c.lien}` : c.notion)).filter(Boolean) };
    case "media":
      return { consigne: a.titre, choix: [], points: [a.transcription, a.script].filter(Boolean) };
  }
}

/**
 * La même activité sous une autre forme : la consigne, les choix (avec leurs feedbacks) et les
 * autres textes sont repris ; ce qui manque reste vide et apparaît dans les problèmes détectés.
 */
export function convertirActivite(a: Activite, genre: Genre): Activite {
  if (a.genre === genre) return a;
  const { consigne, choix, points } = matiere(a);
  const textes = choix.length ? choix.map((c) => c.texte) : points;
  switch (genre) {
    case "cours":
      return {
        genre, introduction: "",
        sections: points.length
          ? points.map((t) => {
            const i = t.indexOf(" : ");
            return i > 0 && i < 80 ? { intertitre: t.slice(0, i), texte: t.slice(i + 3) } : { intertitre: "", texte: t };
          })
          : [{ intertitre: "", texte: "" }],
        exemple: "", a_retenir: consigne, schemas: [],
      };
    case "qcm":
      return {
        genre, questions: [{
          type: choix.filter((c) => c.correct).length > 1 ? "multiple" : "unique",
          enonce: consigne,
          choix: choix.length ? choix : points.slice(0, 5).map((texte) => ({ texte, correct: false, feedback: "" })),
          indice: "", explication: "",
        }],
      };
    case "trous":
      return { genre, consigne, texte: points[0] ?? "", trous: [], explication: "" };
    case "branches":
      return {
        genre, depart: "n1",
        noeuds: [{ id: "n1", situation: consigne, choix: choix.map((c) => ({ texte: c.texte, vers: c.correct ? "f1" : "f2", feedback: c.feedback })) }],
        fins: [
          { id: "f1", titre: "Fin réussie", bilan: "", reussite: true },
          { id: "f2", titre: "Fin à revoir", bilan: "", reussite: false },
        ],
      };
    case "decisions":
      return {
        genre,
        dossier: points.map((contenu, i) => ({ titre: `Document ${i + 1}`, contenu })),
        etapes: [{ situation: "", question: consigne, choix, indice: "" }],
      };
    case "erreurs":
      return {
        genre, consigne, document: "",
        segments: choix.length
          ? choix.map((c) => ({ texte: c.texte, erreur: c.correct, explication: c.feedback }))
          : points.map((texte) => ({ texte, erreur: false, explication: "" })),
      };
    case "tri":
      return { genre, mode: "categories", consigne, categories: [], elements: textes.map((texte) => ({ texte, categorie: "", rang: 0, explication: "" })) };
    case "production":
      return { genre, consigne, modele: "", grille: [], exemple_expert: "" };
    case "information":
      return { genre, points_cles: textes, a_retenir: consigne };
    case "zones":
      return {
        genre, consigne, schema: "",
        zones: textes.map((t) => {
          const i = t.indexOf(" : ");
          return i > 0 ? { libelle: t.slice(0, i), detail: t.slice(i + 3) } : { libelle: t, detail: "" };
        }),
        questions: choix.some((c) => c.correct) && a.genre !== "demonstration" && a.genre !== "tri"
          ? [{ type: choix.filter((c) => c.correct).length > 1 ? "multiple" : "unique", enonce: consigne, choix, indice: "", explication: "" }]
          : [],
      };
    case "curseur":
      return {
        genre, question: consigne, min: 0, max: 100, pas: 1, unite: "", reponse: 0, tolerance: 0,
        feedback_bas: "", feedback_haut: "", explication: points[0] ?? "", source: "",
      };
    case "demonstration":
      return {
        genre, objectif: consigne,
        etapes: (choix.length ? choix.map((c) => ({ action: c.texte, pourquoi: c.feedback })) : points.map((action) => ({ action, pourquoi: "" })))
          .map((e) => ({ ...e, distracteurs: [] })),
      };
    case "synthese":
      return {
        genre, question_recul: consigne,
        carte: textes.map((t) => {
          const i = t.indexOf(" : ");
          return i > 0 ? { notion: t.slice(0, i), lien: t.slice(i + 3) } : { notion: t, lien: "" };
        }),
        plan_action: [
          { rubrique: "Action", aide: "" },
          { rubrique: "Échéance", aide: "" },
          { rubrique: "Indicateur de réussite", aide: "" },
        ],
      };
    case "media":
      return { genre, nature: "video", titre: consigne, script: points.join("\n\n"), decoupage: [], transcription: "", alternative: "", fichier: "" };
  }
}

/** Activité vide d'une forme (nouvel écran). */
export function activiteVide(genre: Genre): Activite {
  return convertirActivite({ genre: "information", points_cles: [], a_retenir: "" }, genre);
}

/* ------------------------------------------------------------------ éléments ajoutés dans l'éditeur */

/** Élément vide ajouté à une liste de l'activité, d'après le nom de la liste. */
export function modeleElement(liste: string, genre?: string): unknown {
  if (genre === "demonstration" && liste === "etapes") return { action: "", pourquoi: "", distracteurs: [""] };
  switch (liste) {
    case "questions": return { type: "unique", enonce: "", choix: [], indice: "", explication: "" };
    case "choix": return { texte: "", correct: false, feedback: "" };
    case "trous": return { reponses: [""], indice: "" };
    case "noeuds": return { id: "", situation: "", choix: [] };
    case "fins": return { id: "", titre: "", bilan: "", reussite: false };
    case "dossier": return { titre: "", contenu: "" };
    case "etapes": return { situation: "", question: "", choix: [], indice: "" };
    case "segments": return { texte: "", erreur: false, explication: "" };
    case "elements": return { texte: "", categorie: "", rang: 0, explication: "" };
    case "grille": return { critere: "", indicateur: "" };
    case "zones": return { libelle: "", detail: "" };
    case "carte": return { notion: "", lien: "" };
    case "plan_action": return { rubrique: "", aide: "" };
    case "decoupage": return { debut: 0, fin: 0, texte: "" };
    case "sections": return { intertitre: "", texte: "" };
    case "schemas": return { forme: "etapes", titre: "", items: [{ libelle: "", detail: "", groupe: "" }], alternative: "" };
    case "items": return { libelle: "", detail: "", groupe: "" };
    default: return ""; // reponses, categories, points_cles, distracteurs : listes de textes
  }
}

/** Choix d'un scénario à embranchements : la cible est un nœud ou une fin. */
export const modeleChoixBranche = () => ({ texte: "", vers: "", feedback: "" });

/* ------------------------------------------------------------------ plan des écrans */

export type Place = { id: string; module: number; ordre: number };

/** Numéros d'ordre 1, 2, 3… dans chaque module, dans l'ordre donné. */
function renumeroter(liste: Place[]): Place[] {
  const compteurs = new Map<number, number>();
  return liste.map((p) => {
    const n = (compteurs.get(p.module) ?? 0) + 1;
    compteurs.set(p.module, n);
    return { ...p, ordre: n };
  });
}

const trier = <T extends Place>(l: T[]): T[] => [...l].sort((a, b) => a.module - b.module || a.ordre - b.ordre);

/** Ne garde que les places qui changent (à écrire en base). */
const changees = (avant: Place[], apres: Place[]) =>
  apres.filter((p) => { const a = avant.find((x) => x.id === p.id); return !a || a.module !== p.module || a.ordre !== p.ordre; });

/**
 * Monter ou descendre un écran. En haut d'un module, il passe à la fin du module précédent ;
 * en bas, au début du suivant. Renvoie les places qui changent.
 */
export function deplacer(liste: Place[], id: string, sens: -1 | 1, nbModules: number): Place[] {
  const l = trier(liste);
  const i = l.findIndex((p) => p.id === id);
  if (i < 0) return [];
  const p = l[i];
  const memeModule = l.filter((x) => x.module === p.module);
  const rang = memeModule.findIndex((x) => x.id === id);
  let nouvelle: Place[];
  if (sens === -1 && rang === 0) {
    if (p.module <= 1) return [];
    nouvelle = l.map((x) => (x.id === id ? { ...x, module: p.module - 1, ordre: Number.MAX_SAFE_INTEGER } : x));
  } else if (sens === 1 && rang === memeModule.length - 1) {
    if (p.module >= nbModules) return [];
    nouvelle = l.map((x) => (x.id === id ? { ...x, module: p.module + 1, ordre: 0 } : x));
  } else {
    const voisin = memeModule[rang + sens];
    nouvelle = l.map((x) => (x.id === id ? { ...x, ordre: voisin.ordre } : x.id === voisin.id ? { ...x, ordre: p.ordre } : x));
  }
  return changees(liste, renumeroter(trier(nouvelle)));
}

/** Place d'un nouvel écran inséré juste après `apres` (ou à la fin du module), et décalages. */
export function inserer(liste: Place[], module: number, apres: string | null): { ordre: number; decalages: Place[] } {
  const memeModule = trier(liste).filter((x) => x.module === module);
  const ref = apres ? memeModule.find((x) => x.id === apres) : undefined;
  const ordre = ref ? ref.ordre + 1 : memeModule.length + 1;
  return { ordre, decalages: memeModule.filter((x) => x.ordre >= ordre).map((x) => ({ ...x, ordre: x.ordre + 1 })) };
}

/** Après la suppression d'un écran : les suivants de son module remontent. */
export function apresSuppression(liste: Place[], id: string): Place[] {
  const reste = trier(liste).filter((x) => x.id !== id);
  return changees(reste, renumeroter(reste));
}

/** Contenu de storyboard d'un écran ajouté à la main. */
export function contenuNouvelEcran(sequence: number, objectif: number): ContenuEcran {
  return {
    sequence, objectif, mouvement: "entrainement_guide", titre: "Nouvel écran", intention: "",
    type_activite: "qcm", contenu: "", reponses: "", evaluation: "aucune", medias: "", duree_media_min: 0, branchements: "", sources: [],
  };
}

/* ------------------------------------------------------------------ versions */

export type EcranInstantane = {
  id: string; module: number; ordre: number; contenu: ContenuEcran; a_verifier: PointAVerifier[];
  modifie_main: boolean; activite: unknown; activite_modifiee: boolean;
};
export type Instantane = { storyboard: Storyboard; ecrans: EcranInstantane[] };

/** Instantané du storyboard et de tous les écrans (contenu et activité). */
export function instantaneDe(storyboard: Storyboard, ecrans: EcranInstantane[]): Instantane {
  return {
    storyboard,
    ecrans: trier(ecrans).map((e) => ({
      id: e.id, module: e.module, ordre: e.ordre, contenu: e.contenu, a_verifier: e.a_verifier ?? [],
      modifie_main: e.modifie_main, activite: e.activite ?? null, activite_modifiee: e.activite_modifiee,
    })),
  };
}

/** Pour revenir à une version : écrans à supprimer (absents de la version) et à réécrire. */
export function planRetour(actuels: string[], v: Instantane): { supprimer: string[]; ecrire: EcranInstantane[] } {
  const gardes = new Set(v.ecrans.map((e) => e.id));
  return { supprimer: actuels.filter((id) => !gardes.has(id)), ecrire: v.ecrans };
}

/** Résumé d'une version pour la liste (« 14 écrans, 12 activités »). */
export function resumeInstantane(v: Instantane): string {
  const activites = v.ecrans.filter((e) => e.activite).length;
  return `${v.ecrans.length} écran(s), ${activites} activité(s)`;
}

/* ------------------------------------------------------------------ graphe des embranchements */

export type BoiteGraphe = {
  id: string; type: "noeud" | "fin"; libelle: string; x: number; y: number;
  etat: "ok" | "depart" | "impasse" | "inatteignable" | "reussite" | "echec";
};
export type LienGraphe = { de: string; vers: string; texte: string; x1: number; y1: number; x2: number; y2: number; inconnu: boolean; boucle: boolean };

export const LARGEUR_BOITE = 180;
export const HAUTEUR_BOITE = 64;
const PAS_X = 250;
const PAS_Y = 96;

/**
 * Disposition en colonnes : le départ, puis les nœuds par distance au départ, les nœuds jamais
 * atteints, enfin les fins. Les impasses et les nœuds jamais atteints sont signalés.
 */
export function dispositionGraphe(a: Extract<Activite, { genre: "branches" }>): { boites: BoiteGraphe[]; liens: LienGraphe[]; largeur: number; hauteur: number } {
  const g = grapheBranches(a);
  const ids = new Set(a.noeuds.map((n) => n.id));
  const profondeur = new Map<string, number>();
  if (ids.has(a.depart)) {
    profondeur.set(a.depart, 0);
    const file = [a.depart];
    while (file.length) {
      const id = file.shift()!;
      for (const c of a.noeuds.find((n) => n.id === id)?.choix ?? []) {
        if (ids.has(c.vers) && !profondeur.has(c.vers)) { profondeur.set(c.vers, profondeur.get(id)! + 1); file.push(c.vers); }
      }
    }
  }
  const maxAtteint = Math.max(-1, ...profondeur.values());
  const colonneInatteignables = maxAtteint + 1;
  const colonnes: string[][] = [];
  const mettre = (col: number, id: string) => { (colonnes[col] ??= []).push(id); };
  for (const n of a.noeuds) mettre(profondeur.get(n.id) ?? colonneInatteignables, n.id);
  const colonneFins = (g.inatteignables.length ? colonneInatteignables : maxAtteint) + 1;
  for (const f of a.fins) mettre(colonneFins, f.id);

  const pos = new Map<string, { x: number; y: number }>();
  colonnes.forEach((liste, c) => (liste ?? []).forEach((id, r) => pos.set(id, { x: 16 + c * PAS_X, y: 40 + r * PAS_Y })));
  const impasses = new Set(g.impasses);
  const inatteignables = new Set(g.inatteignables);
  const court = (t: string) => (t.length > 70 ? `${t.slice(0, 67)}…` : t);
  const boites: BoiteGraphe[] = [
    ...a.noeuds.map((n) => ({
      id: n.id, type: "noeud" as const, libelle: court(n.situation), ...pos.get(n.id)!,
      etat: inatteignables.has(n.id) ? "inatteignable" as const : impasses.has(n.id) ? "impasse" as const : n.id === a.depart ? "depart" as const : "ok" as const,
    })),
    ...a.fins.map((f) => ({ id: f.id, type: "fin" as const, libelle: court(f.titre), ...pos.get(f.id)!, etat: f.reussite ? "reussite" as const : "echec" as const })),
  ];
  const liens: LienGraphe[] = a.noeuds.flatMap((n) => n.choix.map((c) => {
    const de = pos.get(n.id)!;
    const vers = pos.get(c.vers);
    // Choix qui ramène à la même situation : boucle dessinée au-dessus de la boîte
    if (c.vers === n.id) return { de: n.id, vers: c.vers, texte: c.texte, inconnu: false, boucle: true, x1: de.x + 50, y1: de.y, x2: de.x + LARGEUR_BOITE - 50, y2: de.y };
    return {
      de: n.id, vers: c.vers, texte: c.texte, inconnu: !vers, boucle: false,
      x1: de.x + LARGEUR_BOITE, y1: de.y + HAUTEUR_BOITE / 2,
      x2: vers ? vers.x : de.x + LARGEUR_BOITE + 40, y2: vers ? vers.y + HAUTEUR_BOITE / 2 : de.y + HAUTEUR_BOITE / 2,
    };
  }));
  const largeur = Math.max(...boites.map((b) => b.x), 0) + LARGEUR_BOITE + 32;
  const hauteur = Math.max(...boites.map((b) => b.y), 0) + HAUTEUR_BOITE + 32;
  return { boites, liens, largeur, hauteur };
}

/* ------------------------------------------------------------------ avant / après */

const NOMS: Record<string, string> = {
  questions: "Question", choix: "Choix", trous: "Trou", reponses: "Réponse", noeuds: "Situation", fins: "Fin",
  dossier: "Document", etapes: "Décision", segments: "Passage", categories: "Catégorie", elements: "Élément",
  grille: "Critère", points_cles: "Point clé", zones: "Zone", carte: "Notion", plan_action: "Rubrique",
  decoupage: "Passage", distracteurs: "Action fausse", sections: "Partie", schemas: "Schéma", items: "Élément du schéma",
};
export const LIBELLES_CHAMPS: Record<string, string> = {
  type: "Type", enonce: "Énoncé", texte: "Texte", correct: "Bonne réponse", feedback: "Feedback", indice: "Indice",
  explication: "Explication", consigne: "Consigne", depart: "Situation de départ", id: "Identifiant", situation: "Situation",
  vers: "Mène à", titre: "Titre", bilan: "Bilan", reussite: "Fin réussie", contenu: "Contenu", question: "Question",
  document: "Document examiné", erreur: "Contient une erreur", mode: "Mode", categorie: "Catégorie juste", rang: "Rang juste",
  modele: "Modèle à compléter", critere: "Critère", indicateur: "Indicateur", exemple_expert: "Exemple d’expert",
  a_retenir: "À retenir", questions: "Questions", choix: "Choix", trous: "Trous", reponses: "Réponses acceptées",
  noeuds: "Situations", fins: "Fins", dossier: "Dossier", etapes: "Décisions", segments: "Passages du document",
  categories: "Catégories", elements: "Éléments", grille: "Grille d’auto-évaluation", points_cles: "Points clés",
  schema: "Schéma ou objet exploré", zones: "Zones", libelle: "Nom de la zone", detail: "Ce que l’on découvre",
  min: "Minimum", max: "Maximum", pas: "Pas", unite: "Unité", reponse: "Valeur juste", tolerance: "Tolérance",
  feedback_bas: "Feedback si trop bas", feedback_haut: "Feedback si trop haut", source: "Source",
  objectif: "Ce qui est montré", action: "Action de l’expert", pourquoi: "Pourquoi", distracteurs: "Actions fausses (phase « à vous »)",
  question_recul: "Question de recul", carte: "Carte de synthèse", notion: "Notion", lien: "À retenir et liens",
  plan_action: "Plan d’action", rubrique: "Rubrique", aide: "Aide à la saisie",
  nature: "Nature", script: "Script", decoupage: "Découpage (sous-titres)", debut: "Début (s)", fin: "Fin (s)",
  transcription: "Transcription", alternative: "Alternative textuelle", fichier: "Fichier déposé",
  introduction: "Introduction", sections: "Parties du cours", intertitre: "Intertitre", exemple: "Exemple concret",
  schemas: "Schéma dessiné", forme: "Forme du schéma", items: "Éléments du schéma", groupe: "Colonne ou parent",
};
/** Nom d'un élément de liste (« Question 2 »). */
export const nomElement = (liste: string, i: number, genre?: string) =>
  `${genre === "demonstration" && liste === "etapes" ? "Étape" : NOMS[liste] ?? "Élément"} ${i + 1}`;

/** Les textes d'une activité, avec leur emplacement lisible (« Question 1 · Choix 2 · Feedback »). */
export function textesActivite(a: unknown): { chemin: string; valeur: string }[] {
  const res: { chemin: string; valeur: string }[] = [];
  const genre = (a as { genre?: string } | null)?.genre;
  const marcher = (v: unknown, chemin: string[]) => {
    if (typeof v === "string") { res.push({ chemin: chemin.join(" · "), valeur: v }); return; }
    if (typeof v === "boolean") { res.push({ chemin: chemin.join(" · "), valeur: v ? "oui" : "non" }); return; }
    if (typeof v === "number") { res.push({ chemin: chemin.join(" · "), valeur: String(v) }); return; }
    if (Array.isArray(v)) {
      const liste = chemin.length ? chemin[chemin.length - 1] : "";
      const base = chemin.slice(0, -1);
      v.forEach((x, i) => marcher(x, [...base, nomElement(cleDe(liste), i, genre)]));
      return;
    }
    if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) if (k !== "genre") marcher(x, [...chemin, LIBELLES_CHAMPS[k] ?? k]);
    }
  };
  marcher(a, []);
  return res;
}
const cleDe = (libelle: string) => Object.entries(LIBELLES_CHAMPS).find(([, l]) => l === libelle)?.[0] ?? libelle;

/** Comparaison avant / après, ligne par ligne : changé, ajouté, retiré ou identique. */
export function comparerTextes(avant: unknown, apres: unknown): { chemin: string; avant: string; apres: string; change: boolean }[] {
  const a = new Map(textesActivite(avant).map((t) => [t.chemin, t.valeur]));
  const b = new Map(textesActivite(apres).map((t) => [t.chemin, t.valeur]));
  const chemins = [...new Set([...a.keys(), ...b.keys()])];
  return chemins.map((c) => ({ chemin: c, avant: a.get(c) ?? "", apres: b.get(c) ?? "", change: (a.get(c) ?? "") !== (b.get(c) ?? "") }));
}

/* ------------------------------------------------------------------ aperçu protégé */

export const DUREES_APERCU = [1, 7, 30] as const;

/** Le lien est-il encore valable ? */
export const apercuValable = (l: { expire_le: string; revoque: boolean }, maintenant: number) =>
  !l.revoque && new Date(l.expire_le).getTime() > maintenant;
