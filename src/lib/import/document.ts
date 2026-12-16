import { normaliser } from "./tableau";

/**
 * Lecture d'une fiche au format ESME dans du texte extrait d'un Word ou d'un PDF.
 * Les rubriques du catalogue (PUBLIC CIBLE, OBJECTIFS PÉDAGOGIQUES, PRÉREQUIS…) servent
 * de repères, quel que soit leur ordre dans le texte extrait. Le résultat utilise le même
 * format texte que l'éditeur (une ligne par élément ; « ## » pour les séquences).
 *
 * Deux modes : « pdf », où les lignes sont coupées par la mise en page (on recolle les
 * phrases), et « paragraphes » (Word, texte), où chaque ligne est un paragraphe entier.
 */
export type ChampsFiche = Partial<
  Record<
    | "ref"
    | "titre"
    | "sous_thematique"
    | "duree"
    | "modalite"
    | "public_cible"
    | "objectif_general"
    | "objectifs"
    | "prerequis"
    | "methodes"
    | "programme"
    | "les_plus"
    | "proposition"
    | "intervenants"
    | "suite_parcours",
    string
  >
>;

/** Séparateur inséré entre deux pages d'une même fiche (le haut de page suivant est écarté). */
export const SAUT_DE_PAGE = "<<<saut de page>>>";

type Rubrique = keyof ChampsFiche | "objectifs_vises" | "evaluation" | "fin" | "autre";

const RUBRIQUES: [RegExp, Rubrique][] = [
  [/^objectifs pedagogiques$/, "objectifs"],
  [/^objectif general$/, "objectif_general"],
  // Modèle IA 100X21 : objectif général sous « Objectifs pédagogiques », puis les objectifs visés
  [/^les objectifs operationnels vises$/, "objectifs_vises"],
  [/^notre proposition pedagogique$/, "proposition"],
  [/^intervenants?$/, "intervenants"],
  [/^suite de parcours$/, "suite_parcours"],
  [/^public( cible| concerne)?$/, "public_cible"],
  [/^pre-?requis$/, "prerequis"],
  [/^methodes( et moyens)?( pedagogiques)?$/, "methodes"],
  [/^programme$/, "programme"],
  [/^evalu?a?tion individuelle finale? des acquis$/, "evaluation"],
  [/^les \+$/, "les_plus"],
  [/^duree$/, "duree"],
  [/^modalites?$/, "modalite"],
  [/^ref\.? ?:?$/, "ref"],
  [/^(nous contacter|accessibilite)\b/, "fin"],
  // Rubriques des fiches « Fiche Prog » sans équivalent dans la fiche catalogue : écartées
  [/^(objectifs|modalites d'evaluation|tarifs?|indicateurs de( performance)?|adresse|ressources( pedagogiques)?|infos utiles|derniere mise a jour\b.*|mise a jour : .*|notre signature pedagogique|lieu|modalites et delais d'acces)$/, "autre"],
];

/**
 * Rubrique d'une ligne. Certains PDF éclatent les titres en capitales (« M ODALIT É ») :
 * on retente alors sans les espaces.
 */
const rubrique = (ligne: string): Rubrique | null => {
  if (ligne === SAUT_DE_PAGE) return "autre";
  // Une ligne qui commence par une minuscule prolonge le texte (« … ménager les / ressources ») :
  // ce n'est jamais un titre de rubrique.
  if (/^\p{Ll}/u.test(ligne)) return null;
  const n = normaliser(ligne).replace(/\s*:$/, "");
  const trouve = (t: string) => RUBRIQUES.find(([m]) => m.test(t))?.[1] ?? null;
  const direct = trouve(n);
  const lettres = ligne.replace(/[^\p{L}]/gu, "");
  if (direct || lettres.length < 3 || lettres !== lettres.toLocaleUpperCase("fr-FR")) return direct;
  const colle = n.replace(/\s+/g, "");
  return RUBRIQUES.find(([m]) => m.test(colle) || m.test(n.replace(/(\S)\s(?=\S(\s|$))/g, "$1")))?.[1]
    ?? COLLES.find(([m]) => m === colle)?.[1] ?? null;
};

/** Formes sans espaces des rubriques en plusieurs mots (titres éclatés par l'extraction). */
const COLLES: [string, Rubrique][] = [
  ["objectifspedagogiques", "objectifs"],
  ["objectifgeneral", "objectif_general"],
  ["publicconcerne", "public_cible"],
  ["publiccible", "public_cible"],
  ["methodesetmoyenspedagogiques", "methodes"],
  ["modalitesd'evaluation", "autre"],
  ["evaluationindividuellefinaledesacquis", "evaluation"],
  ["evaluationindividuellefinaldesacquis", "evaluation"],
  ["indicateursde", "autre"],
  ["indicateursdeperformance", "autre"],
  ["ressourcespedagogiques", "autre"],
  ["infosutiles", "autre"],
  ["les+", "les_plus"],
  ["lesobjectifsoperationnelsvises", "objectifs_vises"],
  ["notrepropositionpedagogique", "proposition"],
  ["suitedeparcours", "suite_parcours"],
  ["notresignaturepedagogique", "autre"],
  ["modalitesetdelaisd'acces", "autre"],
];

/** Mots écrits en capitales par mise en forme, jamais des sigles. */
const MOTS_COURANTS = new Set(["LE", "LA", "LES", "DE", "DES", "DU", "ET", "EN", "AU", "AUX", "UN", "UNE", "OU", "A", "À"]);


const PUCE = /^[•·▪●◦*-]\s*/;
const estPuce = (l: string) => PUCE.test(l);
const sansPuce = (l: string) => l.replace(PUCE, "").trim();
const finDePhrase = (l: string) => /[.!?…]$/.test(l.trim());
const enMajuscules = (l: string) => {
  const lettres = l.replace(/[^\p{L}]/gu, "");
  return lettres.length >= 4 && lettres === lettres.toLocaleUpperCase("fr-FR");
};

/**
 * Éléments de liste : une puce ouvre un élément ; en mode PDF, les lignes suivantes le prolongent.
 * Quand la liste a des puces, ce qui précède la première est une introduction (« À l'issue… »).
 */
function liste(lignes: string[], mode: Mode, phrases = false): string[] {
  const premiere = lignes.findIndex(estPuce);
  if (premiere > 0) lignes = lignes.slice(premiere);
  const items: string[] = [];
  let ouvert = false;
  for (const l of lignes) {
    if (estPuce(l)) {
      items.push(sansPuce(l));
      ouvert = mode === "pdf";
    } else if (ouvert && items.length) {
      items[items.length - 1] += ` ${l}`;
    } else if (phrases && mode === "pdf" && items.length && !finDePhrase(items.at(-1)!)) {
      items[items.length - 1] += ` ${l}`;
    } else {
      items.push(l);
    }
    if (mode === "pdf" && !estPuce(l) && phrases) ouvert = false;
  }
  return items.map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const recoller = (lignes: string[]) => lignes.join(" ").replace(/\s+/g, " ").trim();

/** Remet en casse de phrase un titre imprimé en capitales, en gardant les sigles connus. */
function casseDePhrase(titre: string, sigles: Set<string>): string {
  if (!enMajuscules(titre)) return titre;
  const mots = titre.toLocaleLowerCase("fr-FR").split(/(\s+|[’'(),:/–-])/);
  return mots
    .map((m, i) => {
      const haut = m.toLocaleUpperCase("fr-FR");
      if (sigles.has(haut) || m.includes("·")) return haut;
      return i === 0 ? m.charAt(0).toLocaleUpperCase("fr-FR") + m.slice(1) : m;
    })
    .join("");
}

/** Titre en lettres espacées (« C O N S T I T U T I O N … ») : les espaces entre mots sont perdus à l'extraction. */
const lettresEspacees = (l: string) => {
  const mots = l.split(/\s+/);
  return mots.length >= 8 && mots.filter((m) => m.length === 1).length / mots.length >= 0.7;
};

const MOTS_OUTILS = "a à au aux avec ce ces comment dans de des du en entre et la le les leur leurs ou où par pour quel quels qui sa ses son sous sur un une vers".split(" ");
const OUTILS = new Set(MOTS_OUTILS);
const ELIDABLES = new Set(["le", "la", "de", "ne", "ce", "que", "sa", "se", "je", "me", "te"]);
/** Débuts de mot possibles en français : consonne + voyelle, voyelle, ou groupe usuel (bl, ch, pr, st…). */
const DEBUT_POSSIBLE = /^([bcdfghjklmnpqrstvwxz][aeiouyàâéèêëîïôöûüœ]|[aeiouyàâéèêîôûœ]|(bl|br|ch|cl|cr|dr|fl|fr|gl|gn|gr|kh|ph|pl|pr|ps|sc|sk|sl|sm|sn|sp|st|sw|th|tr|vr|wh))/;

/**
 * Recompose un titre en lettres espacées à partir du vocabulaire de la fiche elle-même :
 * « R AP P E L S T E C H N I Q U E S E T M AR C H É » → « RAPPELS TECHNIQUES ET MARCHÉ ».
 * Découpage au moindre coût : un mot connu coûte 1, un fragment inconnu beaucoup plus.
 */
function recomposer(ligne: string, vocabulaire: Set<string>): string {
  const colle = ligne.replace(/\s+/g, "").toLocaleLowerCase("fr-FR");
  const debuts = new Set([...vocabulaire].filter((w) => w.length >= 3).map((w) => w.slice(0, 2)));
  // Élisions (« l’ », « d’ », « qu’ ») isolées d'abord : elles se collent au mot suivant
  const morceaux = colle.split(/((?<!\p{L})(?:qu|[ldnsjc])[’']|(?<=\p{L})(?:qu|[ldnsjc])[’']|[^\p{L}’']+)/u).filter(Boolean);
  const mots: string[] = [];
  for (const m of morceaux) {
    if (/[’']$/.test(m) && /\p{L}/u.test(m)) {
      mots.push(m);
      continue;
    }
    if (!/\p{L}/u.test(m)) {
      if (/[’']/.test(m) && mots.length) mots[mots.length - 1] += m;
      else mots.push(m.replace(/[?!:]/g, " $&").trim());
      continue;
    }
    const cout = new Array<number>(m.length + 1).fill(Infinity);
    const coupe = new Array<number>(m.length + 1).fill(0);
    cout[0] = 0;
    for (let i = 1; i <= m.length; i++) {
      for (let j = Math.max(0, i - 25); j < i; j++) {
        const w = m.slice(j, i);
        // Mot connu : 1 (5 s'il est court et pas un mot outil, pour éviter « fin » + « ancière ») ;
        // fragment inconnu : interdit sous 4 lettres (« r » + « appels »), sinon proportionnel à sa longueur
        const connu = vocabulaire.has(w) ? (w.length <= 3 && !OUTILS.has(w) ? 5 : 1) : null;
        // Un fragment inconnu doit pouvoir commencer un mot (« ngle », « rdela » : non)
        const plausible = w.length >= 4 && (debuts.has(w.slice(0, 2)) || DEBUT_POSSIBLE.test(w));
        // « sa » + « uver » : un mot outil suivi d'une voyelle s'élide en français, c'est un mauvais découpage
        const hiatus = j > 0 && ELIDABLES.has(m.slice(coupe[j], j)) && /^[aeiouyéèêâîôûœh]/.test(w) ? 5 : 0;
        const c = cout[j] + hiatus + (connu ?? (plausible ? w.length * 1.2 : 50));
        if (c < cout[i]) [cout[i], coupe[i]] = [c, j];
      }
    }
    const decoupe: string[] = [];
    for (let i = m.length; i > 0; i = coupe[i]) decoupe.unshift(m.slice(coupe[i], i));
    // « L’ » se colle au mot suivant
    if (mots.length && /[’']$/.test(mots.at(-1)!)) mots[mots.length - 1] += decoupe.shift();
    mots.push(...decoupe);
  }
  return mots.join(" ").replace(/\s+([,.;)])/g, "$1").replace(/\s+/g, " ").trim().toLocaleUpperCase("fr-FR");
}

/** Vocabulaire d'une fiche (mots du texte courant), pour recomposer les titres en lettres espacées. */
function vocabulaireDe(lignes: string[]): Set<string> {
  const v = new Set(MOTS_OUTILS);
  for (const l of lignes) {
    if (lettresEspacees(l) || /@|www\./.test(l)) continue;
    for (const w of l.toLocaleLowerCase("fr-FR").split(/[^\p{L}]+/u)) {
      if (w.length < 3) continue;
      v.add(w);
      v.add(w.endsWith("s") ? w.slice(0, -1) : `${w}s`);
      if (/er$/.test(w)) v.add(w.slice(0, -1)); // maîtriser → maîtrise
    }
  }
  // Mots collés dans le texte (« SmartGrids ») : on préfère leurs deux moitiés
  for (const w of [...v]) {
    for (let i = 4; i <= w.length - 4; i++) if (v.has(w.slice(0, i)) && v.has(w.slice(i))) v.delete(w);
  }
  return v;
}

function programme(lignes: string[], mode: Mode, sigles: Set<string>): string {
  const sequences: { titre: string; intro: string[]; points: string[] }[] = [];
  let dansPoint = false;
  lignes.forEach((l, i) => {
    const suivante = lignes[i + 1];
    const titre =
      mode === "pdf"
        ? !estPuce(l) &&
          ((enMajuscules(l) && (!/[.,;)]$/.test(l) || /^[^(].*\S\s*\([\p{Lu}\d ]{1,12}\)$/u.test(l))) || /^\p{Lu}.{2,80}\s?:$/u.test(l) || /^\d{1,2}\s*[–.)-]\s+\p{Lu}/u.test(l))
        : !estPuce(l) && !/[.:;!?…]$/.test(l) && l.length < 100 && suivante !== undefined;
    if (titre) {
      // Titre de séquence en plusieurs lignes (PDF) : on recolle à la précédente s'il n'y a encore rien dessous
      const derniere = sequences.at(-1);
      if (mode === "pdf" && derniere && !derniere.intro.length && !derniere.points.length && enMajuscules(l) && enMajuscules(derniere.titre)) {
        derniere.titre += ` ${l}`;
      }
      else sequences.push({ titre: l, intro: [], points: [] });
      dansPoint = false;
      return;
    }
    const courante = sequences.at(-1) ?? sequences[sequences.push({ titre: "Programme", intro: [], points: [] }) - 1];
    // Mention entre parenthèses sous le titre (« (RUN 1) ») : elle fait partie du titre
    if (mode === "pdf" && !courante.intro.length && !courante.points.length && /^\([^)]{1,20}\)$/.test(l) && sequences.length) {
      courante.titre += ` ${l}`;
      return;
    }
    // Titre coupé en fin de ligne (« … communiquer avec » / « l’IA ») : la suite complète le titre
    if (mode === "pdf" && !courante.intro.length && !courante.points.length && !estPuce(l) && /\b(avec|de|du|des|la|le|les|et|à|au|aux|pour|sur|en|d’|l’|d'|l')$/i.test(courante.titre)) {
      courante.titre += ` ${l}`;
      return;
    }
    if (estPuce(l)) {
      courante.points.push(sansPuce(l));
      dansPoint = mode === "pdf";
    } else if (dansPoint && courante.points.length) {
      courante.points[courante.points.length - 1] += ` ${l}`;
    } else {
      courante.intro.push(l);
    }
  });
  if (mode === "pdf") for (const s of sequences) if (!s.points.length) sousPoints(s);
  return sequences
    .map((s) =>
      [`## ${casseDePhrase(s.titre.replace(/\s+/g, " ").replace(/\s*:$/, "").replace(/^\d{1,2}\s*[–.)-]\s+/, "").trim(), sigles)}`, ...(s.intro.length ? [recoller(s.intro)] : []), ...s.points.map((p) => `- ${p.replace(/\s+/g, " ").trim()}`)].join("\n"),
    )
    .join("\n\n");
}

/**
 * Séquence sans puces, rédigée en « sous-titre / description » (PDF) :
 *   Puissance raccordée par domaine de tension
 *   Rappel des cas d’usage… en HTA et en HTB.
 * Un sous-titre commence un paragraphe et s'arrête quand la ligne suivante commence
 * par une majuscule sans que la phrase soit finie ; il devient le libellé d'un point.
 * Un paragraphe sans sous-titre complète le point précédent.
 */
function sousPoints(s: { intro: string[]; points: string[] }) {
  const l = s.intro;
  const intro: string[] = [];
  const points: { label: string; texte: string[] }[] = [];
  let i = 0;
  while (i < l.length) {
    // paragraphe : jusqu'à une ligne finie par . ! ? ou la fin
    let j = i;
    let label: string[] = [];
    while (j < l.length - 1 && !finDePhrase(l[j]) && /^\p{Ll}/u.test(l[j + 1])) j++;
    if (j < l.length - 1 && !finDePhrase(l[j]) && /^[\p{Lu}\d«]/u.test(l[j + 1]) && j - i < 3) {
      label = l.slice(i, j + 1);
      i = j + 1;
    }
    // Le texte s'arrête en fin de phrase, ou quand la ligne suivante ouvre un nouveau paragraphe (majuscule)
    let k = i;
    while (k < l.length - 1 && !finDePhrase(l[k]) && !/^[\p{Lu}\d«]/u.test(l[k + 1])) k++;
    const texte = label.length && k >= l.length ? [] : l.slice(i, k + 1);
    if (label.length && k >= l.length) i = l.length;
    else i = k + 1;
    if (label.length) points.push({ label: recoller(label).replace(/\s:\s/g, " – "), texte });
    else if (points.length) {
      const t = points.at(-1)!.texte;
      if (t.length && !/[.!?…:;,]$/.test(t.at(-1)!)) t[t.length - 1] += ".";
      t.push(...texte);
    }
    else intro.push(...texte);
  }
  if (!points.length) return;
  s.intro = intro;
  s.points = points.map((p) => (p.texte.length ? `${p.label} : ${recoller(p.texte)}` : p.label));
}

type Mode = "pdf" | "paragraphes";

/**
 * @param libellesThematiques libellés connus (« Intelligence artificielle »…) pour repérer
 *   la sous-thématique, imprimée sans rubrique au-dessus du titre.
 * @param minimumRubriques rubriques exigées pour reconnaître une fiche (1 pour une page de suite).
 * @returns null si le texte ne ressemble pas à une fiche.
 */
export function analyserFiche(
  texte: string,
  mode: Mode,
  libellesThematiques: string[] = [],
  minimumRubriques = 3,
): ChampsFiche | null {
  const lignes = texte
    .split(/\r?\n/)
    .map((l) => l.replace(/ /g, " ").trim())
    .filter(Boolean)
    .filter((l) => !/^\d{1,3}$/.test(l)); // numéros de page seuls
  // Titres en lettres espacées : recomposés, sauf les en-têtes de module suivis de leur titre de séquence
  const vocabulaire = vocabulaireDe(lignes);
  for (let i = lignes.length - 1; i >= 0; i--) {
    if (!lettresEspacees(lignes[i]) || rubrique(lignes[i])) continue;
    const suivante = lignes[i + 1];
    if (suivante && enMajuscules(suivante) && !lettresEspacees(suivante) && !rubrique(suivante)) lignes.splice(i, 1);
    else lignes[i] = recomposer(lignes[i], vocabulaire);
  }

  const cle = (l: string) => normaliser(l).replace(/\s*[-–—]\s*/g, " - ");
  const libelles = new Map(libellesThematiques.map((l) => [cle(l), l]));
  // Sigles écrits en capitales dans le texte courant (« l’IA », « BIM »…), pour la remise en casse
  const sigles = new Set(
    lignes
      .filter((l) => !enMajuscules(l) && !rubrique(l))
      .flatMap((l) => l.match(/(?<![\p{L}\d])[\p{Lu}\d]*\p{Lu}[\p{Lu}\d]*(?![\p{L}\d])/gu) ?? [])
      .filter((m) => m.length >= 2 && !MOTS_COURANTS.has(m)),
  );
  const blocs: { rubrique: Rubrique | "libre"; lignes: string[] }[] = [{ rubrique: "libre", lignes: [] }];
  const titreAvantRef: string[] = [];
  for (const brute of lignes) {
    // Pied de page « 34 Nous contacter : … », parfois collé à la ligne précédente
    const l = brute.replace(/\s*\d{0,3}\s*Nous contacter\s*:.*$/i, "").trim();
    // Référence sur la même ligne que sa rubrique : « RÉF : CYB 100 »
    const refEnLigne = l.match(/^r[ée]f\.?\s*:\s*([A-Z]{2,6}\s?\d{3}\S*)$/i);
    // Fiche exportée avant attribution d'une référence : « RÉF : à attribuer »
    const refAAttribuer = /^r[ée]f\.?\s*:\s*[àa] attribuer$/i.test(l);
    if (refEnLigne || refAAttribuer) {
      // Le titre est imprimé juste au-dessus de la réf. : il peut avoir atterri à la fin du bloc précédent
      const courant = blocs.at(-1)!;
      let n = courant.lignes.length;
      while (n > 0 && !estPuce(courant.lignes[n - 1]) && !/[.!?:;]$/.test(courant.lignes[n - 1])) n--;
      // Préfixe court terminé par « : » (« Executive Bootcamp : », « Le stockage d’énergie : »)
      if (n > 0 && n < courant.lignes.length && /^\p{Lu}.{2,40}\s?:$/u.test(courant.lignes[n - 1]) && !rubrique(courant.lignes[n - 1])) n--;
      titreAvantRef.push(...courant.lignes.splice(n));
      if (refEnLigne) blocs.push({ rubrique: "ref", lignes: [refEnLigne[1]] });
      blocs.push({ rubrique: "libre", lignes: [] });
      continue;
    }
    const r = l ? rubrique(l) : null;
    if (r) blocs.push({ rubrique: r, lignes: [] });
    else if (l) blocs.at(-1)!.lignes.push(l);
    if (l !== brute.trim() && !/^\d{0,3}$/.test(brute.trim())) blocs.push({ rubrique: "fin", lignes: [] });
  }
  const trouvees = new Set(blocs.map((b) => b.rubrique));
  if ([...trouvees].filter((r) => r !== "libre" && r !== "fin" && r !== "autre").length < minimumRubriques) return null;

  // Programme imprimé avant sa rubrique (sous les infos utiles) : la rubrique PROGRAMME reste vide.
  // On reprend alors, dans les blocs écartés, tout ce qui suit le premier titre en capitales.
  const blocProgramme = blocs.find((b) => b.rubrique === "programme");
  if (mode === "pdf" && blocProgramme && !blocProgramme.lignes.some((l) => /\p{L}{3}/u.test(l))) {
    for (const b of blocs) {
      if (b.rubrique !== "autre" && b.rubrique !== "fin") continue;
      const i = b.lignes.findIndex((l) => enMajuscules(l) && l.length >= 15 && !estPuce(l) && !/@/.test(l));
      if (i < 0) continue;
      blocProgramme.lignes = b.lignes.splice(i);
      break;
    }
  }

  // Modèle IA 100X21 : sous « Objectifs pédagogiques », l'objectif général ; les objectifs
  // eux-mêmes suivent « Les objectifs opérationnels visés ».
  if (trouvees.has("objectifs_vises")) {
    const general = blocs.find((b) => b.rubrique === "objectifs");
    if (general && !trouvees.has("objectif_general")) general.rubrique = "objectif_general";
    for (const b of blocs) if (b.rubrique === "objectifs_vises") b.rubrique = "objectifs";
  }

  const champs: ChampsFiche = {};
  const libres: string[] = [];
  for (const b of blocs) {
    // Une ligne entièrement en capitales dans une liste est un élément de mise en page
    // (sous-thématique imprimée en fin de page impaire), jamais un élément de la liste.
    if (["objectifs", "prerequis", "methodes", "les_plus"].includes(b.rubrique)) {
      libres.push(...b.lignes.filter((l) => enMajuscules(l) && !estPuce(l)));
      b.lignes = b.lignes.filter((l) => !enMajuscules(l) || estPuce(l));
    }
    if (!b.lignes.length) continue;
    switch (b.rubrique) {
      case "objectifs": {
        const utiles = b.lignes.filter((l) => !/^a l'issue de la formation|sera capable de\s*:?$/.test(normaliser(l)));
        champs.objectifs = liste(utiles, mode).join("\n");
        break;
      }
      case "prerequis":
        champs.prerequis = liste(b.lignes, mode, true).join("\n");
        break;
      case "methodes": {
        const utiles = b.lignes.filter((l) => !/^une pedagogie active et experientielle combinant/.test(normaliser(l)));
        champs.methodes = (b.lignes.some(estPuce) ? liste(utiles, mode) : mode === "pdf" ? [recoller(utiles)] : utiles).join("\n");
        break;
      }
      case "programme":
        champs.programme = programme(b.lignes, mode, sigles);
        break;
      case "les_plus":
        champs.les_plus = liste(b.lignes, mode, true).join("\n");
        break;
      case "suite_parcours":
        champs.suite_parcours = liste(b.lignes, mode, true).join("\n");
        break;
      case "proposition":
      case "intervenants":
        champs[b.rubrique] = recoller(b.lignes.map(sansPuce));
        break;
      case "duree":
      case "modalite": {
        // Valeur sur une ou deux lignes ; la suite éventuelle n'en fait pas partie
        const [valeur, reste] = premierParagraphe(b.lignes, mode);
        champs[b.rubrique] = valeur;
        libres.push(...reste);
        break;
      }
      case "ref":
        champs.ref = b.lignes[0];
        libres.push(...b.lignes.slice(1));
        break;
      case "objectif_general":
      case "public_cible": {
        // En PDF, le titre et la sous-thématique suivent souvent le public cible sans rubrique.
        const [valeur, reste] = premierParagraphe(b.lignes, mode);
        champs[b.rubrique] = valeur;
        libres.push(...reste);
        break;
      }
      case "libre":
        libres.push(...b.lignes);
        break;
      default:
        break;
    }
  }

  // Lignes hors rubrique : sous-thématique (libellé connu ou capitales) et titre (lignes restantes)
  const titre: string[] = [...titreAvantRef];
  for (const l of titreAvantRef.length ? [] : libres) {
    const libelle = libelles.get(cle(l));
    // Une ligne entièrement en capitales n'est jamais un titre de fiche : c'est la sous-thématique
    if ((libelle && (enMajuscules(l) || l === libelle)) || enMajuscules(l)) champs.sous_thematique ??= libelle ?? l;
    else if (!rubrique(l)) titre.push(l);
  }
  if (titreAvantRef.length) {
    for (const l of libres) {
      const libelle = libelles.get(cle(l));
      if (libelle && enMajuscules(l)) champs.sous_thematique ??= libelle;
    }
  }
  if (titre.length) champs.titre = recoller(titre);
  if (champs.objectif_general) champs.objectif_general = champs.objectif_general.replace(/\.$/, "");
  return champs;
}

/**
 * Premier paragraphe d'un bloc. En mode PDF : on prolonge tant que la ligne suivante
 * commence par une minuscule (phrase coupée) ; une majuscule, un chiffre ouvrent autre chose.
 */
function premierParagraphe(lignes: string[], mode: Mode): [string, string[]] {
  lignes = [sansPuce(lignes[0]), ...lignes.slice(1)];
  if (mode !== "pdf") return [lignes[0], lignes.slice(1)];
  let n = 1;
  const coupee = (l: string) => /(,|\/|[-–]|\b(du|de|des|la|le|les|et|ou|en|à|au|aux|d’|l’|d'|l'))$/i.test(l.trim());
  while (n < lignes.length && !estPuce(lignes[n]) && !finDePhrase(lignes[n - 1]) && (/^\p{Ll}/u.test(lignes[n]) || coupee(lignes[n - 1]))) n++;
  return [recoller(lignes.slice(0, n)), lignes.slice(n)];
}
