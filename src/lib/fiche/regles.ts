import type { Fiche } from "./schema";

/**
 * Règles éditoriales et métier ESME Executive Education, appliquées après chaque
 * génération (et à l'enregistrement). Déterministes : elles ne dépendent pas de l'IA.
 */
export const PREREQUIS_FINAL = "Auto-positionnement individuel initial.";
export const INTRO_METHODES = "La formation repose sur une pédagogie active et expérientielle, combinant :";
export const LIGNE_EVALUATION = "Évaluation individuelle finale des acquis";
export const INTRO_OBJECTIFS = "À l’issue de la formation, le participant sera capable de :";

export type Alerte = { niveau: "bloquant" | "attention"; regle: string; message: string };

export const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Thématiques hors périmètre (cahier des charges). Motifs testés sans accents. */
export const THEMES_EXCLUS: { libelle: string; motif: RegExp }[] = [
  { libelle: "bureautique", motif: /\bbureautique\b|\b(excel|powerpoint|word|outlook)\b(?! de)/ },
  { libelle: "ressources humaines", motif: /\bressources humaines\b|\bdrh?\b|\bpaie\b|\brecrutement\b/ },
  { libelle: "coaching / supervision d'équipes", motif: /\bcoach(ing)?\b|\bsupervision d'?equipes?\b/ },
  { libelle: "santé avancée", motif: /\bsoins?\b|\bmedic(al|aux)\b|\bclinique\b|\bhospitali/ },
  { libelle: "restauration", motif: /\brestauration (collective|commerciale)\b|\bcuisine\b|\bhotellerie\b/ },
  { libelle: "négociateur technico-commercial", motif: /\bnegociat\w* technico-?commercia/ },
];

/** Indices d'un besoin de plateau technique (manipulation d'équipements). */
export const MOTIFS_PLATEAU =
  /\b(plateau technique|banc d'essai|travaux pratiques sur (machine|equipement)|manipulation d'equipements?|soudage|usinage|cablage|habilitation electrique|atelier de maintenance|salle blanche)\b/;

/** Thématique dérogatoire : la fabrication additive peut s'appuyer sur un plateau. */
export const THEMATIQUE_PLATEAU_AUTORISE = "FA";

function texteComplet(f: Fiche): string {
  return [
    f.titre,
    f.public_cible,
    f.objectif_general,
    ...f.objectifs,
    ...f.prerequis,
    ...f.methodes,
    ...f.programme.flatMap((s) => [s.titre, s.intro, ...s.points.map((p) => `${p.label} ${p.texte}`)]),
    ...f.les_plus,
  ].join("\n");
}

/** Mise au format catalogue : corrige ce qui peut l'être sans changer le fond. */
export function normaliser(f: Fiche): Fiche {
  const prerequis = f.prerequis
    .map((p) => p.trim())
    .filter((p) => p && !sansAccents(p).startsWith("auto-positionnement"));
  const methodes = f.methodes
    .map((m) => m.trim())
    .filter((m) => m && !/^(une pedagogie active|la formation repose sur une pedagogie)/.test(sansAccents(m)));
  const programme = f.programme.filter((s) => !sansAccents(s.titre).startsWith("evaluation individuelle"));
  return {
    ...f,
    titre: f.titre.trim().replace(/\.$/, ""),
    duree_jours: Math.max(0.5, Math.round(f.duree_jours * 2) / 2),
    prerequis: [...prerequis.map(avecPoint), PREREQUIS_FINAL],
    methodes,
    programme,
    dispositifs: [...new Set(f.dispositifs)],
  };
}

const avecPoint = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);

/** Un titre de catalogue commence par un verbe à l'impératif (vouvoiement), éventuellement après un préfixe « X : ». */
export function titreALImperatif(titre: string): boolean {
  const apresPrefixe = titre.includes(":") ? titre.split(":").slice(1).join(":") : titre;
  const premiers = apresPrefixe.trim().split(/\s+/).slice(0, 2);
  return premiers.some((m) => /^[a-zà-ÿ’']*ez$/i.test(m.replace(/[^\p{L}’']/gu, "")));
}

export function controler(f: Fiche): Alerte[] {
  const alertes: Alerte[] = [];
  const texte = sansAccents(texteComplet(f));

  if (texte.includes("argent public")) {
    alertes.push({ niveau: "bloquant", regle: "argent_public", message: "L’expression « argent public » est proscrite." });
  }
  for (const t of THEMES_EXCLUS) {
    if (t.motif.test(sansAccents(`${f.titre}\n${f.objectif_general}`))) {
      alertes.push({ niveau: "bloquant", regle: "theme_exclu", message: `Thématique hors périmètre : ${t.libelle}.` });
    }
  }
  const plateau = f.plateau_technique.necessaire || MOTIFS_PLATEAU.test(texte);
  if (plateau && f.thematique !== THEMATIQUE_PLATEAU_AUTORISE) {
    const mention = sansAccents(f.plateau_technique.mention);
    if (!/partenaire|site employeur/.test(mention)) {
      alertes.push({
        niveau: "bloquant",
        regle: "plateau_technique",
        message: "La formation suppose un plateau technique : à réaliser « via partenaire / site employeur » ou à écarter.",
      });
    } else {
      alertes.push({ niveau: "attention", regle: "plateau_technique", message: `Plateau technique : ${f.plateau_technique.mention}` });
    }
  }
  if (!titreALImperatif(f.titre)) {
    alertes.push({ niveau: "attention", regle: "titre_imperatif", message: "Le titre ne commence pas par un verbe à l’impératif." });
  }
  if (f.objectifs.length < 3 || f.objectifs.length > 6) {
    alertes.push({ niveau: "attention", regle: "objectifs", message: `${f.objectifs.length} objectifs pédagogiques (attendu : 3 à 5).` });
  }
  if (!f.programme.length) {
    alertes.push({ niveau: "bloquant", regle: "programme", message: "Le programme ne contient aucune séquence." });
  }
  if (!f.les_plus.length) {
    alertes.push({ niveau: "attention", regle: "les_plus", message: "Aucun « Les + » renseigné." });
  }
  if (!f.methodes.length) {
    alertes.push({ niveau: "attention", regle: "methodes", message: "Aucune méthode pédagogique listée." });
  }
  return alertes;
}

/** Libellé de durée tel qu'imprimé dans le catalogue. */
export function libelleDuree(jours: number): string {
  if (jours === 0.5) return "½ journée";
  if (jours === 1) return "1 jour";
  const n = Number.isInteger(jours) ? String(jours) : String(jours).replace(".", ",");
  return `${n} jours consécutifs`;
}

/** 7 heures par jour de formation. */
export const heuresDe = (jours: number) => jours * 7;

/** Prochaine référence libre d'une thématique : on avance par pas de 10 après la plus haute. */
export function prochaineRef(thematique: string, refsExistantes: string[]): string {
  const nums = refsExistantes
    .map((r) => r.match(new RegExp(`^${thematique} (\\d{3})$`))?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number);
  const max = nums.length ? Math.max(...nums) : 90;
  const suivant = Math.floor(max / 10) * 10 + 10;
  return `${thematique} ${String(suivant).padStart(3, "0")}`;
}
