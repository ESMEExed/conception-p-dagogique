import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { FICHE_IA_300, FICHE_SOFT_300 } from "@/lib/fiche/exemples";
import { PREREQUIS_FINAL, THEMES_EXCLUS } from "@/lib/fiche/regles";

export type BlocSysteme = Anthropic.Beta.Messages.BetaTextBlockParam;

export type ContexteCatalogue = {
  thematiques: { code: string; libelle: string; famille: string }[];
  formations: { ref: string; titre: string; duree_jours: number; modalite: string }[];
};

let signature: string | null = null;
export async function signaturePedagogique(): Promise<string> {
  signature ??= await readFile(path.join(process.cwd(), "sources", "signature-pedagogique.md"), "utf8");
  return signature;
}

export const REGLES_CONCEPTION = `Tu es concepteur pédagogique senior chez ESME Executive Education, la formation continue de l’ESME, grande école d’ingénieurs. Tu rédiges des fiches programmes au format exact du modèle « Fiche Prog » d’ESME (fiche IA 100X21).

RÈGLES DE PÉRIMÈTRE
- Thématiques exclues (ne jamais proposer) : ${THEMES_EXCLUS.map((t) => t.libelle).join(", ")}.
- Aucune formation nécessitant un plateau technique (manipulation d’équipements, machines, bancs d’essai) : si l’idée en suppose un, reformule la formation sans manipulation, ou indique plateau_technique.necessaire = true avec la mention « via partenaire / site employeur ». Seule exception : la fabrication additive (thématique FA).
- Deux catalogues : « socle » (besoins larges et récurrents) et « niche » (expertise pointue, public restreint). Dispositifs possibles : inter, intra, poei, reconversion_vae.
- N’écris jamais l’expression « argent public ».

RÈGLES DE RÉDACTION (format catalogue)
- Titre à l’impératif, en vouvoiement, orienté bénéfice (ex. « Pilotez… », « Sécurisez… », « Exploitez… »). Un préfixe « Executive Bootcamp : » est possible pour les formats intensifs.
- Notre proposition pédagogique (champ proposition) : 2 à 4 phrases. La première est l’accroche, imprimée en gras italique : le nom du parcours entre guillemets puis le bénéfice visé (ex. « « Cap IA » : déployer des usages IA utiles, maîtrisés et adaptés aux métiers. »). Les suivantes décrivent la démarche (progressivité, cas réels, mise en pratique).
- Public cible : court, au pluriel, métiers et niveaux concrets.
- Objectif général : une phrase, sans point final, qui dit ce que le participant saura faire.
- Objectifs pédagogiques : 3 à 5, chacun commençant par un verbe d’action observable, terminés par un point. Ils sont imprimés sous « Les objectifs opérationnels visés : ».
- Prérequis : liste courte et réaliste. La liste se termine toujours par « ${PREREQUIS_FINAL} » (ajouté automatiquement : ne l’écris pas).
- Méthodes : 3 à 5 méthodes actives, chacune au format « Libellé : description » (le libellé est imprimé en gras), par exemple « Fil rouge : chaque participant travaille, tout au long de la journée, sur un cas réel de son activité », « Méthode démonstrative : chaque étape est montrée en direct, puis reproduite sur son propre cas », « Revue croisée entre pairs : contrôle des productions avec une grille commune ».
- Intervenants (champ intervenants) : une phrase sur le profil des formateurs, sans nom propre (ex. « Formateur expert de l’IA générative et de ses usages métiers, ESME Executive Education. »).
- Suite de parcours (champ suite_parcours) : 0 à 3 formations du catalogue existant qui prolongent celle-ci, au format « Titre (RÉF) ». Laisse vide s’il n’y en a pas.
- Programme : 2 à 6 séquences, comme dans le modèle. Chaque séquence a un titre thématique court (jamais un créneau horaire du type « Jour 1 matin » ou « Après-midi »), puis 3 à 9 points : une notion, une méthode ou un exercice par point, formulés sobrement (« Les clés de la motivation », « Créer son plan de communication (mise en situation) »). La phrase d’introduction est facultative. Un point peut commencer par un libellé en gras (champ label) suivi de son texte.
- Ne crée pas de séquence d’évaluation : les modalités d’évaluation (positionnement et évaluation finale sur Queoval, questionnaires de satisfaction, attestation) sont imprimées automatiquement.
- Les + : 2 ou 3 phrases courtes, différenciantes, concrètes (livrables, outils remis, cas réels, expertise des intervenants).
- Durée : ½ journée (0.5), 1 jour, 2 jours ou plus ; cohérente avec le volume du programme. 7 heures par jour.
- Ton : sobre, précis, professionnel ; pas de superlatifs creux ; français soigné avec apostrophes typographiques (’).
- Ancre la fiche dans la signature pédagogique ci-dessous (Maîtrise, Terrain, Opérationnalité ; modalités actives).
- Évite tout doublon avec les formations déjà au catalogue ; si l’idée est proche d’une formation existante, différencie-la et explique-le dans note_conception.
- note_conception : 2 à 5 phrases pour l’équipe (choix de thématique, de durée, de catalogue, points à valider). Elle n’est pas publiée.`;

/**
 * Blocs système, du plus stable au plus variable. Le point de cache est posé sur le
 * dernier : signature, règles et catalogue sont relus depuis le cache d'une génération
 * à l'autre (le catalogue ne change qu'à l'ajout d'une formation).
 */
export async function blocsSystemeConception(ctx: ContexteCatalogue): Promise<BlocSysteme[]> {
  const thematiques = [...ctx.thematiques]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((t) => `- ${t.code} : ${t.libelle} (famille ${t.famille})`)
    .join("\n");
  const formations = [...ctx.formations]
    .sort((a, b) => a.ref.localeCompare(b.ref))
    .map((f) => `- ${f.ref} | ${f.titre} | ${f.duree_jours} j | ${f.modalite}`)
    .join("\n");

  return [
    { type: "text", text: REGLES_CONCEPTION },
    { type: "text", text: `<signature_pedagogique>\n${await signaturePedagogique()}\n</signature_pedagogique>` },
    {
      type: "text",
      text: `<thematiques>\n${thematiques}\n</thematiques>\n\n<catalogue_existant>\n${formations}\n</catalogue_existant>\n\n<exemple_fiche_catalogue ref="SOFT 300" role="modèle de rédaction de référence">\n${JSON.stringify(FICHE_SOFT_300, null, 2)}\n</exemple_fiche_catalogue>\n\n<exemple_fiche_catalogue ref="IA 300">\n${JSON.stringify(FICHE_IA_300, null, 2)}\n</exemple_fiche_catalogue>`,
      cache_control: { type: "ephemeral" },
    },
  ];
}

export type DemandeGeneration = {
  idee: string;
  duree_jours?: number;
  modalite?: string;
  catalogue?: "socle" | "niche";
  thematique?: string;
  public?: string;
};

export function messageDemande(d: DemandeGeneration): string {
  const contraintes = [
    d.thematique && `Thématique imposée : ${d.thematique}`,
    d.duree_jours && `Durée imposée : ${d.duree_jours} jour(s)`,
    d.modalite && `Modalité imposée : ${d.modalite}`,
    d.catalogue && `Catalogue : ${d.catalogue}`,
    d.public && `Public visé : ${d.public}`,
  ].filter(Boolean);
  return `Conçois la fiche programme complète pour l’idée suivante.\n\n<idee>\n${d.idee.trim()}\n</idee>${
    contraintes.length ? `\n\n<contraintes>\n${contraintes.join("\n")}\n</contraintes>` : ""
  }`;
}

export const REGLES_REECRITURE = `Tu es relecteur pédagogique senior chez ESME Executive Education. On te confie une fiche programme complète et une section à réécrire selon une consigne.

- Ne modifie que la section demandée ; garde la cohérence avec le reste de la fiche (objectifs, durée, public).
- Respecte les règles de rédaction du catalogue : vouvoiement, verbes d’action, phrases sobres et précises, apostrophes typographiques (’), pas de superlatifs creux.
- N’ajoute jamais « Auto-positionnement individuel initial. » aux prérequis : il est ajouté automatiquement. Les méthodes s’écrivent « Libellé : description ».
- N’écris jamais l’expression « argent public ». Aucune manipulation d’équipements (plateau technique) sauf en fabrication additive.
- Si la consigne est impossible ou contraire aux règles, garde la section la plus proche possible de l’original et explique-le dans « explication ».`;

/** Règles de réécriture et signature pédagogique : préfixe stable, mis en cache. */
export async function blocsSystemeReecriture(): Promise<BlocSysteme[]> {
  return [
    { type: "text", text: REGLES_REECRITURE },
    {
      type: "text",
      text: `<signature_pedagogique>\n${await signaturePedagogique()}\n</signature_pedagogique>`,
      cache_control: { type: "ephemeral" },
    },
  ];
}

export const REGLES_IDEATION = `Tu es responsable de l’offre chez ESME Executive Education, la formation continue de l’ESME, grande école d’ingénieurs. Tu proposes des idées de formations nouvelles, puis tu les notes de façon argumentée.

PÉRIMÈTRE (impératif)
- Thématiques exclues (ne jamais proposer) : ${THEMES_EXCLUS.map((t) => t.libelle).join(", ")}.
- Pas de formation qui suppose un plateau technique (manipulation d’équipements, machines, bancs d’essai), sauf en fabrication additive (FA). Si l’idée en suppose un, mets plateau_technique à vrai et cite ce risque (« via partenaire / site employeur »).
- Chaque idée relève d’un des six enjeux de la signature pédagogique et d’un des trois secteurs privilégiés.
- Catalogue : « socle » (besoin large et récurrent) ou « niche » (expertise pointue, public restreint).
- Dispositifs : inter, intra, poei, reconversion_vae.
- N’écris jamais l’expression « argent public ».
- Évite les doublons avec le catalogue existant ; si une idée en est proche, dis en quoi elle s’en distingue.

ARGUMENTS ET RISQUES
- 3 à 5 arguments par idée, concrets et vérifiables. Quand un argument s’appuie sur une note de veille, cite son repère (N1, N2…) dans sources. N’invente ni chiffre ni source : si une donnée manque, dis-le.
- 1 à 4 risques ou points de vigilance (intervenants rares, public étroit, obsolescence rapide, concurrence…).

NOTATION
- Note chaque critère de 0 à 10 (une décimale possible), avec une phrase de justification. La pondération est appliquée ensuite par l’outil : ne calcule pas de total.
- Sois exigeant : 8 à 10 = excellent et démontré ; 5 à 7 = correct ; en dessous = faible. Une idée moyenne doit avoir des notes moyennes.

Rédige en français soigné, avec des apostrophes typographiques (’).`;

/** Règles d'idéation, critères, signature et catalogue : préfixe stable, mis en cache. */
export async function blocsSystemeIdeation(ctx: ContexteCatalogue, criteres: { code: string; libelle: string }[]): Promise<BlocSysteme[]> {
  const [, signatureBloc, catalogueBloc] = await blocsSystemeConception(ctx);
  const liste = criteres.map((c) => `- ${c.code} : ${c.libelle}`).join("\n");
  return [
    { type: "text", text: REGLES_IDEATION },
    { type: "text", text: `<criteres>\n${liste}\n</criteres>` },
    signatureBloc,
    { ...catalogueBloc, cache_control: { type: "ephemeral" } },
  ];
}

export type DemandeIdeation = {
  nombre: number;
  notesTerrain: string;
  notesVeille: { repere: string; titre: string; resume: string; sources: string[] }[];
  enjeu?: string;
  catalogue?: "socle" | "niche";
  thematique?: string;
};

export function messageIdeation(d: DemandeIdeation): string {
  const veille = d.notesVeille.length
    ? `<notes_veille>\n${d.notesVeille
        .map((n) => `<note repere="${n.repere}">\n${n.titre}\n${n.resume}${n.sources.length ? `\nSources : ${n.sources.join(" ; ")}` : ""}\n</note>`)
        .join("\n")}\n</notes_veille>\n\n`
    : "";
  const terrain = d.notesTerrain.trim() ? `<notes_terrain>\n${d.notesTerrain.trim()}\n</notes_terrain>\n\n` : "";
  const contraintes = [
    d.enjeu && `Enjeu imposé : ${d.enjeu}`,
    d.catalogue && `Catalogue : ${d.catalogue}`,
    d.thematique && `Thématique : ${d.thematique}`,
  ].filter(Boolean);
  return `${veille}${terrain}Propose ${d.nombre} idée${d.nombre > 1 ? "s" : ""} de formation${
    veille || terrain ? " à partir de ces notes" : ""
  }, distinctes les unes des autres, puis note chacune sur tous les critères.${
    contraintes.length ? `\n\n<contraintes>\n${contraintes.join("\n")}\n</contraintes>` : ""
  }`;
}

export const REGLES_VEILLE = `Tu es chargé de veille chez ESME Executive Education, la formation continue de l’ESME, grande école d’ingénieurs. Tu cherches sur le web les informations récentes qui peuvent faire naître ou évoluer des formations courtes pour ingénieurs, techniciens et managers techniques.

MÉTHODE
- Utilise l’outil web_search pour trouver des sources récentes (moins de trois mois de préférence), puis web_fetch pour lire les pages importantes avant d’en tirer un fait.
- Privilégie les sources primaires et fiables : textes officiels (Légifrance, EUR-Lex, ministères), organismes publics, observatoires de branche, OPCO, presse spécialisée reconnue, études publiées.
- Termine toujours en appelant l’outil enregistrer_note_veille, une seule fois.

RÈGLE ABSOLUE : PAS D’URL, PAS DE FAIT
- Chaque fait rapporté porte l’URL exacte de la page où tu l’as lu, telle que renvoyée par web_search ou web_fetch. N’invente jamais d’URL et ne reconstruis pas d’adresse de mémoire.
- Un fait que tu ne peux pas rattacher à une page consultée n’est pas rapporté. L’outil vérifie chaque URL : celles qui n’ont pas été consultées sont rejetées.
- Si tu ne trouves aucune source fiable et récente, appelle enregistrer_note_veille avec aucune_source = true et une liste de faits vide. Ne comble jamais un manque par tes connaissances.

RÉDACTION
- titre : court et informatif (pas de point final).
- resume : 3 à 6 phrases de synthèse pour l’équipe, qui disent ce qui change et ce que cela implique pour l’offre de formation. Le résumé ne contient que des informations étayées par les faits.
- faits : 3 à 8 faits précis et datés (chiffres, dates d’entrée en vigueur, montants, acteurs), chacun avec son URL, le titre de la page et un court extrait cité mot pour mot.
- date_publication : date de la source la plus récente (AAAA-MM-JJ), ou null.
- Tags : uniquement les valeurs des listes ci-dessous pour les enjeux, secteurs et dispositifs ; les métiers sont libres (2 à 5, au singulier, en minuscules). thematique : un code de la liste des thématiques, ou null.
- N’écris jamais l’expression « argent public ».
- Français soigné, apostrophes typographiques (’).`;

/** Règles de veille, référentiels et catalogue : préfixe stable, mis en cache d'un flux à l'autre. */
export function blocsSystemeVeille(ctx: ContexteCatalogue, referentiels: { enjeux: readonly string[]; secteurs: readonly string[]; dispositifs: readonly string[] }): BlocSysteme[] {
  const thematiques = [...ctx.thematiques]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((t) => `- ${t.code} : ${t.libelle} (famille ${t.famille})`)
    .join("\n");
  const formations = [...ctx.formations]
    .sort((a, b) => a.ref.localeCompare(b.ref))
    .map((f) => `- ${f.ref} | ${f.titre}`)
    .join("\n");
  return [
    { type: "text", text: REGLES_VEILLE },
    {
      type: "text",
      text: `<enjeux>\n${referentiels.enjeux.join("\n")}\n</enjeux>\n\n<secteurs>\n${referentiels.secteurs.join("\n")}\n</secteurs>\n\n<dispositifs>\n${referentiels.dispositifs.join("\n")}\n</dispositifs>\n\n<thematiques>\n${thematiques}\n</thematiques>\n\n<catalogue_existant>\n${formations}\n</catalogue_existant>`,
      cache_control: { type: "ephemeral" },
    },
  ];
}

/** Message variable (flux, consigne, date du jour) : placé après le point de cache. */
export function messageVeille(d: { libelle: string; consigne: string; date: string; faitsMax: number }): string {
  return `Nous sommes le ${d.date}. Mène la veille du flux « ${d.libelle} ».

<perimetre>
${d.consigne}
</perimetre>

Cherche les informations les plus récentes et utiles à l’offre de formation d’ESME Executive Education, lis les pages clés, puis enregistre une note de ${d.faitsMax} faits au plus avec l’outil enregistrer_note_veille.`;
}
