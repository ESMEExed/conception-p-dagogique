import { MOTIFS_PLATEAU, sansAccents, THEMATIQUE_PLATEAU_AUTORISE } from "@/lib/fiche/regles";
import type { TypeSortie } from "./etapes";
import type { Deroule, Quiz, SortieTexte } from "./schemas";

/**
 * Contrôles déterministes des sorties du pipeline, appliqués après l'IA.
 * Une erreur bloque les exports de l'étape (à relancer ou corriger) ; une alerte est affichée.
 */
export type Controles = { erreurs: string[]; alertes: string[] };

export type ContexteControle = {
  duree_heures: number;
  duree_jours: number;
  nb_objectifs: number;
  thematique: string | null;
};

const ARGENT_PUBLIC = /argent\s+public/;
const MENTION_PARTENAIRE = /via (un )?partenaire|site employeur/;

/** Tolérance d'arrondi sur les durées (un quart d'heure n'est pas une erreur de calcul). */
const TOLERANCE_HEURES = 0.01;

const arrondi = (n: number) => Math.round(n * 100) / 100;

function textes(valeur: unknown): string {
  if (typeof valeur === "string") return valeur;
  if (Array.isArray(valeur)) return valeur.map(textes).join("\n");
  if (valeur && typeof valeur === "object") return Object.values(valeur).map(textes).join("\n");
  return "";
}

function reglesCommunes(sortie: unknown, ctx: ContexteControle, c: Controles): void {
  const brut = sansAccents(textes(sortie));
  if (ARGENT_PUBLIC.test(brut)) c.erreurs.push("L’expression « argent public » est proscrite : relancez l’étape.");
  if (ctx.thematique !== THEMATIQUE_PLATEAU_AUTORISE && MOTIFS_PLATEAU.test(brut) && !MENTION_PARTENAIRE.test(brut)) {
    c.alertes.push("Un besoin de plateau technique apparaît : il doit être réalisé « via partenaire / site employeur ».");
  }
}

export function controlerTexte(s: SortieTexte): Controles {
  const c: Controles = { erreurs: [], alertes: [] };
  if (s.synthese.trim().length < 80) c.erreurs.push("L’analyse est vide ou trop courte.");
  if (s.points_cles.length === 0) c.alertes.push("Aucun point clé n’a été dégagé.");
  return c;
}

/** Durée des modules (hors J-3, intersessions et suivi après la formation). */
export function dureeModules(d: Deroule): number {
  return arrondi(
    d.blocs.filter((b) => b.type === "module").reduce((t, b) => t + b.lignes.reduce((s, l) => s + (l.duree_heures || 0), 0), 0),
  );
}

export function controlerDeroule(d: Deroule, ctx: ContexteControle): Controles {
  const c: Controles = { erreurs: [], alertes: [] };
  const modules = d.blocs.filter((b) => b.type === "module");

  const avant = d.blocs[0];
  if (!avant || avant.type !== "avant" || !sansAccents(textes(avant)).includes("positionnement")) {
    c.erreurs.push("Le déroulé doit commencer par le bloc « JOUR J - 3 jours » avec le test de positionnement.");
  }
  if (modules.length === 0) {
    c.erreurs.push("Aucun module de formation n’est décrit.");
    return c;
  }

  const total = dureeModules(d);
  if (Math.abs(total - ctx.duree_heures) > TOLERANCE_HEURES) {
    c.erreurs.push(`La somme des durées des modules (${total} h) ne correspond pas à la durée de la formation (${ctx.duree_heures} h).`);
  }
  const demiJournees = Math.max(1, Math.round(ctx.duree_jours * 2));
  if (modules.length !== demiJournees) {
    c.alertes.push(`${modules.length} module(s) pour ${demiJournees} demi-journée(s) : vérifiez le découpage.`);
  }

  modules.forEach((m) => {
    if (m.lignes.length === 0) c.erreurs.push(`« ${m.titre} » ne contient aucune séquence.`);
    m.lignes.forEach((l, i) => {
      const ou = `« ${m.titre} », ligne ${i + 1}`;
      if (!(l.duree_heures > 0)) c.erreurs.push(`${ou} : durée manquante.`);
      if (!l.objectif_general.trim()) c.erreurs.push(`${ou} : objectif pédagogique manquant.`);
      if (!l.methodes.trim()) c.erreurs.push(`${ou} : méthodes et activités manquantes.`);
      if (!l.evaluation.trim()) c.erreurs.push(`${ou} : modalité de suivi et d’évaluation manquante.`);
    });
  });

  // Lu dans la colonne « suivi et évaluation » du dernier module, pas dans ses contenus
  const evaluationFinale = sansAccents(modules.at(-1)!.lignes.map((l) => l.evaluation).join("\n"));
  if (!evaluationFinale.includes("acquis")) c.erreurs.push("Le dernier module doit se terminer par l’évaluation des acquis.");
  if (!evaluationFinale.includes("satisfaction")) c.alertes.push("L’évaluation de satisfaction n’apparaît pas en fin de formation.");

  reglesCommunes(d, ctx, c);
  return c;
}

export const NB_QUESTIONS_POSITIONNEMENT = { min: 8, max: 15 };
export const NB_CHOIX = 4;

export function controlerQuiz(q: Quiz, type: "quiz_positionnement" | "quiz_acquis", ctx: ContexteControle): Controles {
  const c: Controles = { erreurs: [], alertes: [] };
  const n = q.questions.length;

  if (type === "quiz_positionnement") {
    if (n < NB_QUESTIONS_POSITIONNEMENT.min || n > NB_QUESTIONS_POSITIONNEMENT.max) {
      c.erreurs.push(`Le quiz de positionnement compte ${n} question(s) : il en faut entre ${NB_QUESTIONS_POSITIONNEMENT.min} et ${NB_QUESTIONS_POSITIONNEMENT.max}.`);
    }
  } else {
    const minimum = Math.max(2 * ctx.nb_objectifs, 6);
    if (n < minimum) c.erreurs.push(`Le quiz des acquis compte ${n} question(s) : il en faut au moins ${minimum} (2 par objectif pédagogique).`);
    for (let o = 1; o <= ctx.nb_objectifs; o++) {
      if (!q.questions.some((x) => x.objectif === o)) c.erreurs.push(`Aucune question n’évalue l’objectif pédagogique n° ${o}.`);
    }
    const hauts = q.questions.filter((x) => !["memoriser", "comprendre"].includes(x.niveau_bloom)).length;
    if (n > 0 && hauts * 3 < n) c.alertes.push("Moins d’un tiers des questions dépasse le niveau « comprendre » : l’opérationnalité est peu évaluée.");
  }

  const vus = new Set<string>();
  q.questions.forEach((x, i) => {
    const num = `Question ${i + 1}`;
    if (!x.enonce.trim()) c.erreurs.push(`${num} : énoncé vide.`);
    const cle = sansAccents(x.enonce).replace(/\W+/g, " ").trim();
    if (vus.has(cle)) c.erreurs.push(`${num} : question en double.`);
    vus.add(cle);
    if (x.choix.length !== NB_CHOIX) c.erreurs.push(`${num} : ${x.choix.length} proposition(s) au lieu de ${NB_CHOIX}.`);
    if (new Set(x.choix.map((ch) => sansAccents(ch).trim())).size !== x.choix.length || x.choix.some((ch) => !ch.trim())) {
      c.erreurs.push(`${num} : propositions vides ou identiques.`);
    }
    if (!Number.isInteger(x.bonne_reponse) || x.bonne_reponse < 0 || x.bonne_reponse >= x.choix.length) {
      c.erreurs.push(`${num} : la bonne réponse ne désigne aucune proposition.`);
    }
    if (x.objectif < 0 || x.objectif > ctx.nb_objectifs) c.erreurs.push(`${num} : objectif n° ${x.objectif} inexistant dans la fiche.`);
  });

  if (n >= 4) {
    const positions = new Set(q.questions.map((x) => x.bonne_reponse));
    if (positions.size === 1) c.alertes.push("La bonne réponse est toujours à la même position : variez-la.");
  }
  reglesCommunes(q, ctx, c);
  return c;
}

export function controlerSortie(type: TypeSortie, sortie: unknown, ctx: ContexteControle): Controles {
  switch (type) {
    case "deroule":
      return controlerDeroule(sortie as Deroule, ctx);
    case "quiz_positionnement":
    case "quiz_acquis":
      return controlerQuiz(sortie as Quiz, type, ctx);
    default: {
      const c = controlerTexte(sortie as SortieTexte);
      reglesCommunes(sortie, ctx, c);
      return c;
    }
  }
}
