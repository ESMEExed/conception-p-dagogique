import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION } from "@/lib/fiche/regles";
import type { Fiche } from "@/lib/fiche/schema";
import { classeurXlsx, type Cellule, type Feuille } from "@/lib/tableur";
import { dureeModules } from "./controles";
import { LIBELLES_BLOOM, type Deroule, type Quiz } from "./schemas";

const LIBELLES_DISPOSITIFS: Record<string, string> = { inter: "Inter", intra: "Intra", poei: "POEI", reconversion_vae: "Reconversion-VAE" };

export type EnTeteExport = { ref: string | null; fiche: Fiche; dureeHeures: number; date: Date };

const nombre = (n: number) => String(n).replace(".", ",");

/** Déroulé au format du « Déroulé pédagogique type ESME Executive Education » : cartouche puis tableau à 9 colonnes. */
export function feuilleDeroule(d: Deroule, e: EnTeteExport): Feuille {
  const lignes: Cellule[][] = [];
  for (const b of d.blocs) {
    if (!b.lignes.length) {
      lignes.push([b.titre, "", null, "", "", "", "", "", ""]);
      continue;
    }
    b.lignes.forEach((l, i) =>
      lignes.push([
        i === 0 ? b.titre : "",
        l.horaire,
        l.duree_heures || null,
        l.objectif_general,
        l.sous_objectifs,
        l.methodes,
        l.contenus,
        l.ressources,
        l.evaluation,
      ]),
    );
  }
  return {
    nom: "Déroulé pédagogique",
    preambule: [
      ["FORMATION :", `${e.ref ? `${e.ref} – ` : ""}${e.fiche.titre}`],
      ["DISPOSITIF :", e.fiche.dispositifs.map((x) => LIBELLES_DISPOSITIFS[x] ?? x).join(" / ") || "(à préciser)"],
      ["MODALITÉ :", e.fiche.modalite],
      ["DURÉE en heures :", nombre(e.dureeHeures)],
      ["INTERVENANT :", "(à préciser)"],
      ["Mis à jour le :", e.date.toLocaleDateString("fr-FR")],
      ["Objectif de la formation (stratégique) :", d.objectif_strategique],
    ],
    colonnes: [
      { titre: "JOUR", largeur: 22 },
      { titre: "HORAIRE", largeur: 14 },
      { titre: "DURÉE en heures", largeur: 10 },
      { titre: "Objectifs pédagogiques généraux", largeur: 32 },
      { titre: "Sous-objectifs pédagogiques opérationnels", largeur: 36 },
      { titre: "Méthodes pédagogiques et activités associées", largeur: 40 },
      { titre: "Contenus abordés", largeur: 40 },
      { titre: "Ressources pédagogiques et moyens techniques", largeur: 30 },
      { titre: "Modalité de suivi et d'évaluation", largeur: 30 },
    ],
    lignes,
    pied: ["TOTAL des modules", "", dureeModules(d), "", "", "", "", "", ""],
  };
}

const LETTRES = ["A", "B", "C", "D", "E", "F"];

export function feuilleQuiz(nom: string, q: Quiz, objectifs: string[]): Feuille {
  const max = Math.max(4, ...q.questions.map((x) => x.choix.length));
  return {
    nom,
    preambule: [["Consigne :", q.consigne]],
    colonnes: [
      { titre: "N°", largeur: 5 },
      { titre: "Question", largeur: 50 },
      ...LETTRES.slice(0, max).map((l) => ({ titre: `Proposition ${l}`, largeur: 28 })),
      { titre: "Bonne réponse", largeur: 9 },
      { titre: "Objectif visé", largeur: 36 },
      { titre: "Niveau (Bloom)", largeur: 12 },
      { titre: "Explication", largeur: 45 },
    ],
    lignes: q.questions.map((x, i) => [
      i + 1,
      x.enonce,
      ...LETTRES.slice(0, max).map((_, k) => x.choix[k] ?? ""),
      LETTRES[x.bonne_reponse] ?? "",
      x.objectif === 0 ? "Prérequis" : `${x.objectif}. ${objectifs[x.objectif - 1] ?? ""}`,
      LIBELLES_BLOOM[x.niveau_bloom],
      x.explication,
    ]),
  };
}

export function derouleVersXlsx(d: Deroule, e: EnTeteExport): Promise<Uint8Array> {
  return classeurXlsx(feuilleDeroule(d, e));
}

export function quizVersXlsx(quiz: { positionnement?: Quiz; acquis?: Quiz }, objectifs: string[]): Promise<Uint8Array> {
  const feuilles: Feuille[] = [];
  if (quiz.positionnement) feuilles.push(feuilleQuiz("Positionnement J-3", quiz.positionnement, objectifs));
  if (quiz.acquis) feuilles.push(feuilleQuiz("Évaluation des acquis", quiz.acquis, objectifs));
  return classeurXlsx(feuilles);
}

/* ------------------------------------------------------------------------------------------
 * Export Queoval : onglets « Reprise catégorie » et « Reprise Produits » du modèle de reprise
 * de données de Queoval (colonnes dans l'ordre du modèle, valeurs des listes du modèle).
 * ---------------------------------------------------------------------------------------- */

export const CATALOGUE_QUEOVAL = "Catalogue ESME Executive Education";

/** Périmètres d'export : le catalogue publié, ou aussi les programmes validés par la pédagogie. */
export const PERIMETRES_QUEOVAL = {
  publie: ["publie"],
  valide: ["publie", "valide_pedagogie"],
} as const;

/** Valeurs des listes du modèle Queoval (onglet VA) retenues pour l'offre ESME. */
export const NIVEAU_QUEOVAL = "Autres formations professionnelles";
export const NATURE_QUEOVAL =
  "Actions d’adaptation au poste de travail, liées à l'évolution ou au maintien dans l’emploi ou de développement des compétences des salariés";

/** Spécialité de formation (nomenclature NSF du modèle) par sous-thématique. À valider par l'équipe. */
export const SPECIALITE_QUEOVAL: Record<string, string> = {
  ENR: "Energie, génie climatique",
  PV: "Energie, génie climatique",
  SGRID: "Energie, génie climatique",
  STK: "Energie, génie climatique",
  ENRJ: "Energie, génie climatique",
  DATAC: "Energie, génie climatique",
  HT: "Electricité, électronique",
  FA: "Technologies industrielles fondamentales",
  DL: "Technologies industrielles fondamentales",
  IA: "Informatique, traitement de l'information, réseaux de transmission",
  CYB: "Informatique, traitement de l'information, réseaux de transmission",
  LEAD: "Développement des capacités comportementales et relationnelles",
  SOFT: "Développement des capacités comportementales et relationnelles",
  INTR: "Spécialités plurivalentes des échanges et de la gestion",
  PROJ: "Spécialités plurivalentes des échanges et de la gestion",
  STRA: "Spécialités plurivalentes des échanges et de la gestion",
};

export const COLONNES_PRODUITS_QUEOVAL = [
  "Clef unique Catégorie",
  "Clé unique Produit",
  "Code unique Produit",
  "Intitulé du produit",
  "Durée en heures",
  "Capacité max stagiaires",
  "Capacité min stagiaires",
  "Niveau",
  "Spécialité",
  "Nature",
  "Tarif principal",
  "Autre tarif",
  "Nb d'unités",
  "Type d'unités",
  "Mode de calcul",
  "Code article",
  "Objectifs",
  "Programme",
  "Pédagogie",
  "Public concerné",
] as const;

export type ProgrammeQueoval = {
  ref: string | null;
  thematique: string | null;
  libelleThematique: string;
  dureeHeures: number;
  fiche: Fiche;
};

export function texteObjectifs(f: Fiche): string {
  return [f.objectif_general, "", INTRO_OBJECTIFS, ...f.objectifs.map((o) => `- ${o}`)].join("\n");
}

export function texteProgramme(f: Fiche): string {
  const sequences = f.programme.map((s) =>
    [s.titre.toUpperCase(), s.intro, ...s.points.map((p) => `- ${p.label ? `${p.label} : ` : ""}${p.texte}`)].filter(Boolean).join("\n"),
  );
  return [...sequences, LIGNE_EVALUATION].join("\n\n");
}

export function textePedagogie(f: Fiche): string {
  return [INTRO_METHODES, ...f.methodes.map((m) => `- ${m}`)].join("\n");
}

/** Clé unique Queoval : la référence sans espace (« IA 300 » → « IA300 »). */
export const cleProduit = (ref: string) => ref.replace(/\s+/g, "").toUpperCase();

export function feuillesQueoval(programmes: ProgrammeQueoval[]): { feuilles: Feuille[]; ignores: string[] } {
  const ignores: string[] = [];
  const retenus = programmes.filter((p) => {
    if (!p.ref || !p.thematique) ignores.push(`« ${p.fiche.titre} » : sans référence ou sans sous-thématique.`);
    return Boolean(p.ref && p.thematique);
  });
  retenus.sort((a, b) => a.ref!.localeCompare(b.ref!, "fr", { numeric: true }));

  const categories = new Map<string, string>();
  for (const p of retenus) categories.set(p.thematique!, p.libelleThematique || p.thematique!);

  return {
    ignores,
    feuilles: [
      {
        nom: "Reprise catégorie",
        colonnes: [
          { titre: "Nom Catalogue Formation", largeur: 34 },
          { titre: "Clé unique Catégorie", largeur: 20 },
          { titre: "Nom Catégorie", largeur: 40 },
        ],
        lignes: [...categories].sort(([a], [b]) => a.localeCompare(b)).map(([code, libelle]) => [CATALOGUE_QUEOVAL, code, libelle]),
      },
      {
        nom: "Reprise Produits",
        colonnes: COLONNES_PRODUITS_QUEOVAL.map((titre) => ({
          titre,
          largeur: ["Objectifs", "Programme", "Pédagogie", "Public concerné", "Intitulé du produit"].includes(titre) ? 50 : 16,
        })),
        lignes: retenus.map((p) => [
          p.thematique,
          cleProduit(p.ref!),
          p.ref,
          p.fiche.titre,
          p.dureeHeures,
          null, // capacités : propres à chaque session, non connues de l'outil
          null,
          NIVEAU_QUEOVAL,
          SPECIALITE_QUEOVAL[p.thematique!] ?? "Technologies industrielles fondamentales",
          NATURE_QUEOVAL,
          null, // tarifs : non gérés dans l'outil
          null,
          1,
          "Forfait",
          "Forfait prix unitaire",
          "Formation",
          texteObjectifs(p.fiche),
          texteProgramme(p.fiche),
          textePedagogie(p.fiche),
          p.fiche.public_cible,
        ]),
      },
    ],
  };
}

export async function queovalVersXlsx(programmes: ProgrammeQueoval[]): Promise<{ octets: Uint8Array; nb: number; ignores: string[] }> {
  const { feuilles, ignores } = feuillesQueoval(programmes);
  return { octets: await classeurXlsx(feuilles), nb: feuilles[1].lignes.length, ignores };
}
