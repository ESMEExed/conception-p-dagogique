/**
 * Contrôle qualité du module e-learning avant validation et export (section 8 du cahier des
 * charges). Contrôles automatiques : les points « bloquants » empêchent de valider et
 * d'exporter ; les autres sont à lire. Fonctions pures, testées.
 */
import { estNotee, genresPour, problemesActivite } from "./activites";
import { lireActivite, type CoursLecteur } from "./lecteur";
import type { LigneTransposition, ObjectifDistanceIA } from "./regles";
import { controlesExport } from "./scorm";
import { couverture, dureeEcran, identifiantEcran, type Ecran, type ModuleStoryboard } from "./storyboard";
import { textesActivite } from "./editeur";

export const RUBRIQUES_QUALITE = ["objectifs", "ecrans", "activites", "accessibilite", "exactitude", "diffusion"] as const;
export type RubriqueQualite = (typeof RUBRIQUES_QUALITE)[number];
export const LIBELLES_RUBRIQUE: Record<RubriqueQualite, string> = {
  objectifs: "Objectifs travaillés et évalués",
  ecrans: "Écrans et durées",
  activites: "Activités et feedbacks",
  accessibilite: "Accessibilité",
  exactitude: "Exactitude et sources",
  diffusion: "Diffusion",
};

export type PointQualite = {
  niveau: "bloquant" | "avertissement";
  rubrique: RubriqueQualite;
  message: string;
  ecran?: { id: string; ident: string };
};

/* ------------------------------------------------------------------ contrastes (WCAG 2.1 AA) */

function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rapport de contraste entre deux couleurs (#rrggbb), de 1 à 21. */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Les couples texte / fond du lecteur (lecteur.css). Seuil AA : 4,5 pour le texte courant,
 * 3 pour les grands titres. Un test vérifie que ces couleurs sont bien celles de la feuille de style.
 */
export const COULEURS_LECTEUR = {
  bleu: "#174290", nuit: "#162259", prune: "#6a2b62", framboise: "#eb63a0", framboiseFonce: "#a8285f",
  sable: "#f4e4d9", creme: "#fbf4ee", texte: "#2b3560", vert: "#0b6b49", blanc: "#ffffff",
} as const;
const C = COULEURS_LECTEUR;
export const PAIRES_LECTEUR: { usage: string; texte: string; fond: string; grand?: boolean }[] = [
  { usage: "Texte courant sur fond blanc", texte: C.texte, fond: C.blanc },
  { usage: "Texte courant sur fond crème", texte: C.texte, fond: C.creme },
  { usage: "Titres bleus sur fond blanc", texte: C.bleu, fond: C.blanc, grand: true },
  { usage: "Liens et boutons secondaires bleus", texte: C.bleu, fond: C.blanc },
  { usage: "Bouton principal (blanc sur bleu)", texte: C.blanc, fond: C.bleu },
  { usage: "Étiquettes prune sur fond blanc", texte: C.prune, fond: C.blanc },
  { usage: "Bandeau d’aperçu (prune sur sable)", texte: C.prune, fond: C.sable },
  { usage: "Pastille « Évaluation finale » (blanc sur framboise foncé)", texte: C.blanc, fond: C.framboiseFonce },
  { usage: "Résultat juste (vert sur blanc)", texte: C.vert, fond: C.blanc },
  { usage: "Score insuffisant (framboise foncé sur blanc)", texte: C.framboiseFonce, fond: C.blanc, grand: true },
  { usage: "Texte nuit sur fond crème", texte: C.nuit, fond: C.creme },
];

export function verifierContrastes(paires = PAIRES_LECTEUR) {
  return paires.map((p) => {
    const r = contraste(p.texte, p.fond);
    return { ...p, rapport: Math.round(r * 100) / 100, ok: r >= (p.grand ? 3 : 4.5) };
  });
}

/* ------------------------------------------------------------------ textes à repérer */

/** Textes laissés en attente : « à compléter », « TODO », « lorem ipsum », « XXX », crochets vides… */
const ATTENTE = /\b(?:todo|tbd|lorem ipsum|xxx+)\b|à compléter|a completer|à remplir|\[\s*(?:…|\.\.\.)?\s*\]|\{\{|\binsérer\b|\bplaceholder\b/i;
const A_VERIFIER = /à vérifier|a verifier/i;
const INTERDIT = /argent public/i;
/** Un fait qui demande une source : pourcentage, montant, article ou texte de loi, norme. */
const FAIT_A_SOURCER = /\d\s?%|\d[\d\s]*\s?(?:€|euros?)\b|\barticle\s+[LRD]?\.?\s?\d|\bloi\b|\bdécret\b|\bnorme\b|\bISO\s?\d|\bNF\s?[A-Z]?\s?\d/i;

export const estEnAttente = (t: string) => ATTENTE.test(t);

/* ------------------------------------------------------------------ contrôles */

type EcranProduit = Ecran & { activite?: unknown };

export function controlesQualite(args: {
  objectifs: readonly string[];
  bilan?: ObjectifDistanceIA[];
  lignes: Pick<LigneTransposition, "ordre" | "decision">[];
  modules: ModuleStoryboard[];
  ecrans: EcranProduit[];
  motsParMinute: number;
  cours: CoursLecteur;
  filRouge?: { titre: string; situation: string };
  relecture?: { le: string } | null;
  derniereModification?: string | null;
}): PointQualite[] {
  const res: PointQualite[] = [];
  const ajouter = (niveau: PointQualite["niveau"], rubrique: RubriqueQualite, message: string, e?: EcranProduit) =>
    res.push({ niveau, rubrique, message, ...(e ? { ecran: { id: e.id, ident: identifiantEcran(e) } } : {}) });
  const ecrans = [...args.ecrans].sort((a, b) => a.module - b.module || a.ordre - b.ordre);
  const jeux = new Map(ecrans.map((e) => [e.id, lireActivite(e.activite)]));

  if (!ecrans.length) {
    ajouter("bloquant", "ecrans", "Le module n’a aucun écran.");
    return res;
  }

  /* Objectifs : chacun travaillé, et évalué par une activité qui donne une note */
  for (const c of couverture(args.objectifs, ecrans, args.bilan)) {
    if (!c.distance) {
      ajouter("avertissement", "objectifs", `Objectif ${c.numero} : non atteignable entièrement à distance${c.temps_synchrone ? ` (temps synchrone prévu : ${c.temps_synchrone})` : ""}.`);
      continue;
    }
    if (!c.travaille) { ajouter("bloquant", "objectifs", `Objectif ${c.numero} : travaillé par aucun écran.`); continue; }
    const evalues = ecrans.filter((e) => e.contenu.objectif === c.numero && (e.contenu.evaluation === "formative" || e.contenu.evaluation === "finale"));
    if (!evalues.length) { ajouter("bloquant", "objectifs", `Objectif ${c.numero} : évalué par aucun écran (évaluation formative ou finale).`); continue; }
    const notes = evalues.filter((e) => { const a = jeux.get(e.id); return a && estNotee(a); });
    if (!notes.length) ajouter("bloquant", "objectifs", `Objectif ${c.numero} : les écrans qui l’évaluent (${evalues.map(identifiantEcran).join(", ")}) n’ont pas d’activité notée.`);
  }

  /* Écrans : rattachement, contenu, durées */
  const seqConnues = new Map(args.lignes.map((l) => [l.ordre, l.decision]));
  args.modules.forEach((_, i) => {
    if (!ecrans.some((e) => e.module === i + 1)) ajouter("bloquant", "ecrans", `Le module ${i + 1} n’a aucun écran.`);
  });
  for (const e of ecrans) {
    const id = identifiantEcran(e);
    if (!seqConnues.has(e.contenu.sequence)) ajouter("bloquant", "ecrans", `${id} : rattaché à une séquence du déroulé qui n’existe pas (S${e.contenu.sequence}).`, e);
    else if (seqConnues.get(e.contenu.sequence) !== "elearning") ajouter("avertissement", "ecrans", `${id} : rattaché à S${e.contenu.sequence}, qui n’est pas décidée en e-learning.`, e);
    if (e.contenu.objectif < 1 || e.contenu.objectif > args.objectifs.length) ajouter("bloquant", "ecrans", `${id} : rattaché à un objectif qui n’existe pas (${e.contenu.objectif}).`, e);
    if (!e.contenu.titre.trim()) ajouter("bloquant", "ecrans", `${id} : sans titre.`, e);
    if (!e.contenu.contenu.trim()) ajouter("bloquant", "ecrans", `${id} : contenu vide.`, e);
    if (!(dureeEcran(e.contenu, args.motsParMinute) > 0)) ajouter("bloquant", "ecrans", `${id} : durée non calculable.`, e);
  }
  args.cours.modules.forEach((m, i) => {
    if (m.ecrans.length && (m.duree_min < 10 || m.duree_min > 20)) ajouter("avertissement", "ecrans", `Module ${i + 1} : ${m.duree_min} min (10 à 20 minutes attendues).`);
  });

  /* Activités, feedbacks, accessibilité des médias */
  for (const e of ecrans) {
    const id = identifiantEcran(e);
    const a = jeux.get(e.id);
    if (!a) { ajouter("bloquant", "activites", `${id} : aucune activité produite (ou activité illisible).`, e); continue; }
    const rubrique: RubriqueQualite = a.genre === "media" ? "accessibilite" : "activites";
    for (const p of problemesActivite(a)) ajouter("bloquant", rubrique, `${id} : ${p}`, e);
    if (!genresPour(e.contenu.type_activite).includes(a.genre)) ajouter("avertissement", "activites", `${id} : forme d’activité différente de celle prévue au storyboard.`, e);
    if (a.genre === "media") {
      if (!a.fichier) ajouter("avertissement", "accessibilite", `${id} : média pas encore déposé ; l’apprenant lira sa transcription.`, e);
      else if (!(e.contenu.duree_media_min > 0)) ajouter("bloquant", "ecrans", `${id} : média déposé sans durée (à renseigner dans les réglages de l’écran).`, e);
    }
  }

  /* Textes : en attente, à vérifier, interdits, faits sans source */
  for (const e of ecrans) {
    const id = identifiantEcran(e);
    const a = jeux.get(e.id);
    const textes = [e.contenu.titre, e.contenu.contenu, ...(a ? textesActivite(a).map((t) => t.valeur) : [])];
    const tout = textes.join("\n");
    if (textes.some(estEnAttente)) ajouter("bloquant", "ecrans", `${id} : texte en attente (« à compléter », « TODO »…) encore présent.`, e);
    if (A_VERIFIER.test(tout)) ajouter("bloquant", "exactitude", `${id} : mention « à vérifier » encore présente dans le texte.`, e);
    if (INTERDIT.test(tout)) ajouter("bloquant", "exactitude", `${id} : expression « argent public » à retirer.`, e);
    const ouverts = e.a_verifier.filter((p) => !p.leve_le);
    if (ouverts.length) ajouter("bloquant", "exactitude", `${id} : ${ouverts.length} point(s) « à vérifier » à lever par une personne (${ouverts.map((p) => `« ${p.texte} »`).join(", ")}).`, e);
    if (!e.contenu.sources.length && FAIT_A_SOURCER.test(tout)) ajouter("avertissement", "exactitude", `${id} : chiffre, norme ou texte cité sans source.`, e);
  }
  if (args.filRouge?.situation && !/fictif|fictive|inventé|imaginaire/i.test(`${args.filRouge.titre} ${args.filRouge.situation}`)) {
    ajouter("avertissement", "exactitude", "Le fil rouge n’est pas signalé comme fictif : si le cas est inventé, dites-le.");
  }

  /* Accessibilité du lecteur : contrastes */
  for (const p of verifierContrastes()) {
    if (!p.ok) ajouter("bloquant", "accessibilite", `Contraste insuffisant : ${p.usage} (${p.rapport}:1).`);
  }

  /* Diffusion : assistance, taille de l'état enregistré, relecture */
  const as = args.cours.assistance;
  if (!as.technique?.trim() || !as.pedagogique?.trim() || !as.delai?.trim()) {
    ajouter("bloquant", "diffusion", "Assistance technique et pédagogique, et délai de réponse, à renseigner (affichés à l’apprenant ; jamais inventés).");
  }
  for (const c of controlesExport(args.cours)) {
    if (c.niveau === "bloquant") ajouter("bloquant", "diffusion", c.message);
  }
  if (!args.relecture) ajouter("avertissement", "diffusion", "Relecture critique par l’IA pas encore faite.");
  else if (args.derniereModification && args.derniereModification > args.relecture.le) {
    ajouter("avertissement", "diffusion", "Des écrans ont changé depuis la relecture critique : relancez-la si les changements sont importants.");
  }
  return res;
}

export const bloquantsQualite = (l: PointQualite[]) => l.filter((p) => p.niveau === "bloquant");

/** Points regroupés par rubrique, dans l'ordre d'affichage. */
export function parRubrique(l: PointQualite[]): { rubrique: RubriqueQualite; points: PointQualite[] }[] {
  return RUBRIQUES_QUALITE.map((rubrique) => ({ rubrique, points: l.filter((p) => p.rubrique === rubrique) }));
}

