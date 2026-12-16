import { diffWordsWithSpace } from "diff";
import { FicheSchema, type Fiche, type TypeSection } from "./schema";

/**
 * Représentation texte de chaque section : c'est ce que le formateur édite, et c'est
 * sur ce texte que l'on calcule les différences (propositions IA, versions).
 *
 * - texte simple : public cible, objectif général, note de conception
 * - listes : un élément par ligne (objectifs, prérequis, méthodes, les +)
 * - programme : « ## Titre », puis l'introduction, puis « - Libellé : texte » par point
 * - plateau technique : « oui » ou « non » sur la première ligne, puis la mention
 */
export const LIBELLES_SECTIONS: Record<TypeSection, string> = {
  public_cible: "Public cible",
  proposition: "Notre proposition pédagogique",
  objectif_general: "Objectif général",
  objectifs: "Objectifs pédagogiques",
  prerequis: "Prérequis",
  methodes: "Méthodes et moyens pédagogiques",
  programme: "Programme",
  les_plus: "Les +",
  intervenants: "Intervenants",
  suite_parcours: "Suite de parcours",
  plateau_technique: "Plateau technique",
  note_conception: "Note de conception (interne)",
};

export const AIDES_SECTIONS: Partial<Record<TypeSection, string>> = {
  objectifs: "Un objectif par ligne, commençant par un verbe d’action.",
  prerequis: "Un prérequis par ligne. « Auto-positionnement individuel initial. » est ajouté automatiquement en dernier.",
  methodes: "Une modalité par ligne. L’introduction « La formation repose sur une pédagogie active et expérientielle, combinant : » est ajoutée automatiquement.",
  les_plus: "Un argument par ligne.",
  proposition: "Facultatif. 2 à 4 phrases ; la première est l’accroche, imprimée en gras italique.",
  intervenants: "Facultatif. Le profil des intervenants, sans nom. Par défaut : « Formateurs experts du domaine… ».",
  suite_parcours: "Facultatif. Une formation par ligne, avec sa réf. entre parenthèses.",
  programme: "« ## Titre de séquence », puis une phrase d’introduction, puis un point par ligne : « - Libellé : texte » (le libellé est facultatif).",
  plateau_technique: "Première ligne : « oui » ou « non ». Ensuite, la mention (ex. « via partenaire / site employeur »).",
};

const LISTES = ["objectifs", "prerequis", "methodes", "les_plus", "suite_parcours"] as const;
/** Sections facultatives : elles peuvent rester vides. */
export const FACULTATIVES: readonly TypeSection[] = ["proposition", "intervenants", "suite_parcours", "note_conception", "prerequis", "les_plus"];
const estListe = (t: TypeSection): t is (typeof LISTES)[number] => (LISTES as readonly string[]).includes(t);

export function versTexte(type: TypeSection, valeur: unknown): string {
  if (estListe(type)) return ((valeur as string[] | undefined) ?? []).join("\n");
  if (type === "programme") {
    return (valeur as Fiche["programme"])
      .map((s) =>
        [`## ${s.titre}`, ...(s.intro ? [s.intro] : []), ...s.points.map((p) => `- ${p.label ? `${p.label} : ` : ""}${p.texte}`)].join("\n"),
      )
      .join("\n\n");
  }
  if (type === "plateau_technique") {
    const v = valeur as Fiche["plateau_technique"];
    return [v.necessaire ? "oui" : "non", ...(v.mention ? [v.mention] : [])].join("\n");
  }
  return String(valeur ?? "");
}

const lignes = (texte: string) => texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

/** Sépare « Libellé : texte » ; un deux-points tardif (après 60 caractères) reste dans le texte. */
export function point(ligne: string): { label: string; texte: string } {
  const contenu = ligne.replace(/^[-•·*]\s*/, "");
  const i = contenu.search(/\s:\s|\s:$/);
  if (i > 0 && i <= 60) return { label: contenu.slice(0, i).trim(), texte: contenu.slice(i).replace(/^\s*:\s*/, "").trim() };
  return { label: "", texte: contenu };
}

export class ErreurSection extends Error {}

export function depuisTexte(type: TypeSection, texte: string): unknown {
  if (estListe(type)) return lignes(texte).map((l) => l.replace(/^[-•·*]\s*/, ""));
  if (type === "programme") {
    const sequences: Fiche["programme"] = [];
    for (const l of lignes(texte)) {
      if (l.startsWith("#")) {
        sequences.push({ titre: l.replace(/^#+\s*/, ""), intro: "", points: [] });
        continue;
      }
      const courante = sequences.at(-1);
      if (!courante) throw new ErreurSection("Le programme doit commencer par un titre de séquence (« ## Titre »).");
      if (/^[-•·*]\s/.test(l)) courante.points.push(point(l));
      else courante.intro = courante.intro ? `${courante.intro} ${l}` : l;
    }
    return sequences;
  }
  if (type === "plateau_technique") {
    const [premiere = "non", ...reste] = lignes(texte);
    return { necessaire: /^(oui|vrai|true|1)$/i.test(premiere), mention: reste.join(" ") };
  }
  return texte.trim();
}

/** Valide une valeur de section contre le schéma de fiche. */
export function validerSection(type: TypeSection, valeur: unknown): string | null {
  const r = FicheSchema.shape[type].safeParse(valeur);
  if (!r.success) return `Section « ${LIBELLES_SECTIONS[type]} » invalide : ${r.error.issues[0]?.message ?? "format inattendu"}.`;
  if (FACULTATIVES.includes(type)) return null;
  if (Array.isArray(valeur) && valeur.length === 0) {
    return `La section « ${LIBELLES_SECTIONS[type]} » ne peut pas être vide.`;
  }
  if (typeof valeur === "string" && !valeur) {
    return `La section « ${LIBELLES_SECTIONS[type]} » ne peut pas être vide.`;
  }
  return null;
}

export type Morceau = { texte: string; type: "egal" | "ajout" | "retrait" };

/** Différences mot à mot entre deux textes. */
export function differences(avant: string, apres: string): Morceau[] {
  return diffWordsWithSpace(avant, apres).map((p) => ({
    texte: p.value,
    type: p.added ? "ajout" : p.removed ? "retrait" : "egal",
  }));
}
