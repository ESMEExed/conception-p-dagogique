// Règles de la veille sourcée : un fait n'est conservé que s'il porte une URL
// http(s), et, pour une note produite par recherche web, une URL réellement consultée.
import { DISPOSITIFS, ENJEUX, SECTEURS, type Dispositif } from "@/lib/idees/referentiel";

export const FLUX = {
  sectorielle: {
    libelle: "Sectorielle",
    consigne:
      "Actualité des secteurs énergie et environnement, industrie, numérique : investissements, plans de filière, tensions de recrutement, technologies qui se diffusent en entreprise et créent des besoins de compétences.",
  },
  reglementaire: {
    libelle: "Réglementaire",
    consigne:
      "Textes et décisions qui changent les obligations des entreprises ou le financement de la formation : lois, décrets, directives européennes (IA Act, NIS2, CSRD…), réforme de la formation professionnelle, France Travail, OPCO, CPF, Qualiopi, certifications RNCP / RS.",
  },
  pedagogique: {
    libelle: "Pédagogique",
    consigne:
      "Pratiques et tendances de la formation des adultes et de l’enseignement supérieur : modalités hybrides, apprentissage par projet, IA en formation, évaluation des compétences, études sur l’efficacité des formats courts.",
  },
  metiers: {
    libelle: "Métiers",
    consigne:
      "Évolution des métiers d’ingénieurs, de techniciens et de managers techniques : nouveaux métiers, compétences émergentes, études prospectives (France Stratégie, observatoires de branche, APEC, OPCO), reconversions.",
  },
} as const;
export type Flux = keyof typeof FLUX;
export const LISTE_FLUX = Object.keys(FLUX) as Flux[];

export const STATUTS_NOTE = { nouvelle: "Nouvelle", lue: "Lue", archivee: "Archivée" } as const;
export type StatutNote = keyof typeof STATUTS_NOTE;

/** Lignes de faits proposées dans le formulaire de saisie manuelle. */
export const NB_FAITS_SAISIE = 6;

export const MOTIF_SANS_URL = "Fait sans URL : un fait non sourcé n’est pas conservé.";
export const MOTIF_URL_INVALIDE = "URL invalide : seules les adresses http(s) sont acceptées.";
export const MOTIF_NON_CONSULTEE = "URL non consultée pendant la recherche : la source ne peut pas être vérifiée.";
export const RESUME_SANS_SOURCE = "Aucune source vérifiable n’a été trouvée pour ce flux lors de cette recherche. Aucun fait n’est rapporté.";

export type FaitPropose = {
  texte: string;
  url?: string | null;
  titre_source?: string | null;
  extrait_cite?: string | null;
};
export type SourceRetenue = { fait: string; url: string; titre: string; extrait_cite: string };
export type FaitRejete = { texte: string; url: string | null; motif: string };

/** URL http(s) bien formée, sinon null. */
export function urlValide(url: string | null | undefined): string | null {
  const brute = (url ?? "").trim();
  if (!brute) return null;
  try {
    const u = new URL(brute);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Forme comparable d'une URL : hôte sans « www. », sans fragment ni barre finale, paramètres de suivi retirés. */
export function normaliserUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    for (const p of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(p)) u.searchParams.delete(p);
    const hote = u.hostname.toLowerCase().replace(/^www\./, "");
    const chemin = u.pathname.replace(/\/+$/, "");
    return `${hote}${chemin}${u.search}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

type BlocReponse = { type: string; [cle: string]: unknown };

/**
 * URL réellement remontées par les outils serveur au cours de la recherche :
 * résultats de web_search, pages lues par web_fetch, et URL citées dans le texte.
 */
export function urlsConsultees(blocs: readonly BlocReponse[]): Set<string> {
  const urls = new Set<string>();
  const ajouter = (u: unknown) => {
    if (typeof u === "string" && urlValide(u)) urls.add(normaliserUrl(u));
  };
  for (const b of blocs) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content as { type?: string; url?: unknown }[]) if (r?.type === "web_search_result") ajouter(r.url);
    } else if (b.type === "web_fetch_tool_result") {
      const c = b.content as { type?: string; url?: unknown } | undefined;
      if (c?.type === "web_fetch_result") ajouter(c.url);
    } else if (b.type === "text" && Array.isArray(b.citations)) {
      for (const c of b.citations as { url?: unknown }[]) ajouter(c?.url);
    }
  }
  return urls;
}

/**
 * Trie les faits proposés : un fait sans URL, avec une URL invalide ou (si la liste des
 * URL consultées est fournie) avec une URL jamais consultée est rejeté avec son motif.
 */
export function trierFaits(faits: readonly FaitPropose[], consultees?: Set<string>) {
  const retenus: SourceRetenue[] = [];
  const rejetes: FaitRejete[] = [];
  const vus = new Set<string>();
  for (const f of faits) {
    const texte = sansArgentPublic(f.texte ?? "").trim();
    if (!texte) continue;
    const brute = (f.url ?? "").trim();
    if (!brute) {
      rejetes.push({ texte, url: null, motif: MOTIF_SANS_URL });
      continue;
    }
    const url = urlValide(brute);
    if (!url) {
      rejetes.push({ texte, url: brute, motif: MOTIF_URL_INVALIDE });
      continue;
    }
    if (consultees && !consultees.has(normaliserUrl(url))) {
      rejetes.push({ texte, url, motif: MOTIF_NON_CONSULTEE });
      continue;
    }
    const cle = `${normaliserUrl(url)}|${texte.toLowerCase()}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    retenus.push({
      fait: texte,
      url,
      titre: (f.titre_source ?? "").trim().slice(0, 300),
      extrait_cite: (f.extrait_cite ?? "").trim().slice(0, 1000),
    });
  }
  return { retenus, rejetes };
}

/** Retire toute phrase contenant l'expression proscrite. */
export function sansArgentPublic(texte: string): string {
  if (!/argent\s+public/i.test(texte)) return texte;
  return texte
    .split(/(?<=[.!?])\s+/)
    .filter((p) => !/argent\s+public/i.test(p))
    .join(" ");
}

export type Tags = { tags_enjeux: string[]; tags_secteurs: string[]; tags_metiers: string[]; tags_dispositifs: Dispositif[] };

/** Ne garde que les tags du référentiel (enjeux, secteurs, dispositifs) ; métiers libres, courts et dédoublonnés. */
export function filtrerTags(t: Partial<Record<keyof Tags, readonly string[] | null | undefined>>): Tags {
  const dans = <T extends string>(liste: readonly T[], v: readonly string[] | null | undefined) =>
    [...new Set((v ?? []).filter((x): x is T => (liste as readonly string[]).includes(x)))];
  const codesDispositifs = DISPOSITIFS.map(([c]) => c);
  const metiers = [
    ...new Set(
      (t.tags_metiers ?? [])
        .map((m) => m.trim().replace(/\s+/g, " "))
        .filter((m) => m.length >= 3 && m.length <= 60)
        .map((m) => m.charAt(0).toLowerCase() + m.slice(1)),
    ),
  ].slice(0, 6);
  return {
    tags_enjeux: dans(ENJEUX, t.tags_enjeux),
    tags_secteurs: dans(SECTEURS, t.tags_secteurs),
    tags_metiers: metiers,
    tags_dispositifs: dans(codesDispositifs, t.tags_dispositifs),
  };
}

export type NoteGeneree = {
  titre: string;
  resume: string;
  date_publication?: string | null;
  thematique?: string | null;
  faits: FaitPropose[];
  tags_enjeux: string[];
  tags_secteurs: string[];
  tags_metiers: string[];
  tags_dispositifs: string[];
};

export type NoteTraitee = {
  note: Tags & {
    flux: Flux;
    titre: string;
    resume: string;
    date_publication: string | null;
    thematique: string | null;
    aucune_source: boolean;
  };
  sources: SourceRetenue[];
  rejetes: FaitRejete[];
};

/**
 * Post-traitement déterministe d'une note produite par recherche web : les faits non
 * vérifiables sont écartés ; s'il n'en reste aucun, la note le dit au lieu d'inventer.
 */
export function traiterNoteGeneree(
  flux: Flux,
  sortie: NoteGeneree,
  ctx: { consultees: Set<string>; thematiques: readonly string[]; aujourdHui?: Date },
): NoteTraitee {
  const { retenus, rejetes } = trierFaits(sortie.faits, ctx.consultees);
  const tags = filtrerTags(sortie);
  const thematique = sortie.thematique && ctx.thematiques.includes(sortie.thematique) ? sortie.thematique : null;
  const date = datePlausible(sortie.date_publication, ctx.aujourdHui ?? new Date());
  if (!retenus.length) {
    return {
      note: {
        flux, ...tags, thematique,
        titre: `Veille ${FLUX[flux].libelle.toLowerCase()} : aucune source vérifiable`,
        resume: RESUME_SANS_SOURCE,
        date_publication: null,
        aucune_source: true,
      },
      sources: [],
      rejetes,
    };
  }
  return {
    note: {
      flux, ...tags, thematique,
      titre: sansArgentPublic(sortie.titre).trim().slice(0, 200) || `Veille ${FLUX[flux].libelle.toLowerCase()}`,
      resume: sansArgentPublic(sortie.resume).trim(),
      date_publication: date,
      aucune_source: false,
    },
    sources: retenus,
    rejetes,
  };
}

/** Date AAAA-MM-JJ, pas dans le futur ; sinon null. */
export function datePlausible(d: string | null | undefined, aujourdHui: Date): string | null {
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  if (Number.isNaN(t) || t > aujourdHui.getTime() + 86_400_000) return null;
  return d;
}

export type SaisieNote = {
  flux: string;
  titre: string;
  resume: string;
  date_publication?: string;
  thematique?: string;
  faits: FaitPropose[];
} & Partial<Record<keyof Tags, string[]>>;

/**
 * Saisie manuelle : la note est refusée tant qu'un fait n'a pas d'URL valide (le
 * rédacteur corrige), plutôt que d'écarter le fait en silence.
 */
export function verifierSaisieNote(s: SaisieNote): { erreurs: string[]; sources: SourceRetenue[] } {
  const erreurs: string[] = [];
  if (!(LISTE_FLUX as string[]).includes(s.flux)) erreurs.push("Choisissez le flux de veille.");
  if (s.titre.trim().length < 5) erreurs.push("Le titre doit faire au moins 5 caractères.");
  if (/argent\s+public/i.test(`${s.titre} ${s.resume}`)) erreurs.push("L’expression « argent public » est proscrite.");
  const faits = s.faits.filter((f) => (f.texte ?? "").trim() || (f.url ?? "").trim());
  if (!faits.length) erreurs.push("Ajoutez au moins un fait accompagné de son URL.");
  faits.forEach((f, i) => {
    const n = `Fait n° ${i + 1}`;
    if (!(f.texte ?? "").trim()) erreurs.push(`${n} : l’énoncé du fait est vide.`);
    else if (/argent\s+public/i.test(f.texte)) erreurs.push(`${n} : l’expression « argent public » est proscrite.`);
    if (!(f.url ?? "").trim()) erreurs.push(`${n} : ${MOTIF_SANS_URL}`);
    else if (!urlValide(f.url)) erreurs.push(`${n} : ${MOTIF_URL_INVALIDE}`);
  });
  if (erreurs.length) return { erreurs, sources: [] };
  return { erreurs, sources: trierFaits(faits).retenus };
}
