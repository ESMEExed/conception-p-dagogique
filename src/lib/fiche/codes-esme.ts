// Codification ESME des formations spécifiques Inter et Intra (process d'enregistrement) :
// code de base + X + numéro d'ordre, par exemple « IA 100X2 ». Fonctions pures, testées.

/** Code ESME complet : « IA 100X2 ». */
export const MOTIF_CODE_ESME = /^([A-Z]{2,6} \d{3})X([1-9]\d*)$/;
/** Code de base : « IA 100 ». */
export const MOTIF_CODE_BASE = /^[A-Z]{2,6} \d{3}$/;

export type CodeEsme = { base: string; numero: number };

export function lireCodeEsme(ref: string | null | undefined): CodeEsme | null {
  const m = ref ? MOTIF_CODE_ESME.exec(ref) : null;
  return m ? { base: m[1], numero: Number(m[2]) } : null;
}

export const estCodeEsme = (ref: string | null | undefined) => lireCodeEsme(ref) !== null;

/**
 * « ia100 », « IA-100 », « réf. IA 100 » → « IA 100 » ; null si le texte n'est pas un code de base.
 * Un code complet (« IA 100X2 ») n'est pas un code de base.
 */
export function normaliserCodeBase(brut: string | null | undefined): string | null {
  const m = (brut ?? "")
    .replace(/^r[ée]f\.?\s*:?\s*/i, "")
    .trim()
    .match(/^([a-z]{2,6})\s*[- ]?\s*(\d{3})$/i);
  return m ? `${m[1].toUpperCase()} ${m[2]}` : null;
}

/** Prochain code d'une base : plus grand numéro existant + 1 (même logique que la base de données). */
export function prochainCodeEsme(base: string, codesPris: readonly string[]): string {
  const max = Math.max(0, ...codesPris.map(lireCodeEsme).filter((c): c is CodeEsme => c?.base === base).map((c) => c.numero));
  return `${base}X${max + 1}`;
}

const MOTS_VIDES = new Set(
  "a au aux avec dans de des du en et l la le les leur leurs par pour sur un une vos votre d les son sa ses ou à".split(" "),
);
const mots = (t: string) =>
  new Set(
    t
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length > 2 && !MOTS_VIDES.has(m)),
  );

export type FormationCatalogue = { ref: string; titre: string; thematique: string };

/**
 * Code de base proposé quand la demande n'en donne pas : la formation du catalogue la plus proche
 * par l'intitulé, dans la même thématique (mots en commun). À défaut de mot commun, la première
 * formation de la thématique ; sans formation au catalogue, « THÉMATIQUE 100 ». À faire valider.
 */
export function codeBaseProche(titre: string, thematique: string, catalogue: readonly FormationCatalogue[]): string {
  const candidats = catalogue
    .filter((f) => f.thematique === thematique && normaliserCodeBase(f.ref))
    .sort((a, b) => a.ref.localeCompare(b.ref, "fr", { numeric: true }));
  if (!candidats.length) return `${thematique} 100`;
  const cible = mots(titre);
  let meilleur = candidats[0];
  let score = 0;
  for (const f of candidats) {
    const m = mots(f.titre);
    const communs = [...m].filter((x) => cible.has(x)).length;
    const s = communs / Math.max(1, new Set([...m, ...cible]).size);
    if (s > score) [meilleur, score] = [f, s];
  }
  return meilleur.ref;
}

/** Intitulé court pour le nom de fichier : les premiers mots, 50 caractères au plus. */
export function intituleCourt(titre: string, max = 50): string {
  const t = titre.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max + 1);
  let court = coupe.lastIndexOf(" ") > 20 ? coupe.slice(0, coupe.lastIndexOf(" ")) : t.slice(0, max);
  // Pas de petit mot en fin d'intitulé (« … pour les »)
  const PETITS = /\s+(?:à|a|au|aux|de|des|du|d’|d'|en|et|la|le|les|l’|l'|pour|par|sur|avec|dans|un|une|vos|votre|ou)$/i;
  for (let prec = ""; prec !== court; ) [prec, court] = [court, court.replace(/[\s,;:–-]+$/, "").replace(PETITS, "")];
  return court;
}

/**
 * Nom de fichier selon la convention : « CODE - Intitulé court - NOM CLIENT Inter - AAAA-MM-JJ ».
 * Null si la formation n'a pas de code ESME ou pas de client : on garde alors le nom habituel.
 */
export function nomFichierEsme(p: { ref: string | null; titre: string; client: string | null; type: "inter" | "intra" | null; date: string }): string | null {
  if (!estCodeEsme(p.ref) || !p.client?.trim() || !p.type) return null;
  const client = p.client.trim().toLocaleUpperCase("fr-FR").replace(/[\\/:*?"<>|]+/g, " ");
  return `${p.ref} - ${intituleCourt(p.titre)} - ${client} ${p.type === "inter" ? "Inter" : "Intra"} - ${p.date}`;
}

/** Date du jour à Paris au format AAAA-MM-JJ. */
export const dateDuJour = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/** Durée au format du Tableau de suivi : « ½ j », « 1 j », « 2 j ». */
export function dureeTableau(jours: number | null): string {
  if (jours === null || !Number.isFinite(jours)) return "";
  if (jours === 0.5) return "½ j";
  return `${String(jours).replace(".", ",")} j`;
}

export type LigneTableau = {
  code: string;
  domaine: string;
  duree: string;
  intitule: string;
  formateur: string;
  client: string;
  codeClient: string;
  parcours: string;
  date: string;
  observation: string;
};

/** Colonnes du Tableau de suivi des références (onglet Formations), dans l'ordre. */
export const COLONNES_TABLEAU = [
  "Code", "Au catalogue 2027", "Domaine", "Durée", "Intitulé", "Formateur", "Client", "Code client", "Parcours / ordre", "Date création / MAJ", "Observation",
] as const;

/** Libellé du client selon la convention : « NOM CLIENT (Inter) » ou « NOM CLIENT ». */
export function libelleClient(client: string | null, type: "inter" | "intra" | null): string {
  const nom = client?.trim().toLocaleUpperCase("fr-FR") ?? "";
  if (!nom) return "";
  return type === "inter" ? `${nom} (Inter)` : nom;
}

/** Ligne prête à coller dans le Tableau (colonnes séparées par des tabulations). */
export function ligneTableauTexte(l: LigneTableau): string {
  return [l.code, "SPECIFIQUE", l.domaine, l.duree, l.intitule, l.formateur, l.client, l.codeClient, l.parcours, l.date, l.observation]
    .map((v) => v.replace(/[\t\r\n]+/g, " "))
    .join("\t");
}
