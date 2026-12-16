import JSZip from "jszip";

/**
 * Support déposé par le formateur, lu en texte (diapositive par diapositive, ou page par page)
 * pour servir de base au support ESME : « reprise » remet le contenu au format ESME sans
 * ajouter de notion, « etoffer » le remet au format et l'enrichit, « notes » rédige un support
 * complet à partir de notes brutes (plan, idées, mots-clés). Le nombre de diapositives
 * suit toujours la durée des modules du déroulé.
 */
import { type ModeSource } from "./modes";
export { MODES_SOURCE, LIBELLES_MODE, type ModeSource } from "./modes";

export type DiapoSource = { numero: number; texte: string; notes: string };
export type SourceSupport = { fichier_id: string; nom: string; mode: ModeSource; diapos: DiapoSource[] };

/** Formats lisibles comme support du formateur. */
export const EXTENSIONS_SOURCE = ["pptx", "pdf", "docx", "txt", "md"] as const;
/** Texte gardé au plus (environ 40 000 jetons) : au-delà, le reste est ignoré et signalé. */
export const TEXTE_MAX = 150_000;

export class ErreurSource extends Error {}

export const extensionSource = (nom: string) => {
  const ext = nom.split(".").pop()?.toLowerCase() ?? "";
  return (EXTENSIONS_SOURCE as readonly string[]).includes(ext) ? (ext as (typeof EXTENSIONS_SOURCE)[number]) : null;
};

const entites = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

/** Texte d'une partie PowerPoint : un paragraphe par ligne. */
function texteXml(xml: string): string {
  return (xml.match(/<a:p[ >][\s\S]*?<\/a:p>/g) ?? [])
    .map((p) => entites((p.match(/<a:t>([\s\S]*?)<\/a:t>/g) ?? []).map((t) => t.slice(5, -6)).join("")).trim())
    .filter(Boolean)
    .join("\n");
}

const numeroDe = (chemin: string) => Number(chemin.match(/(\d+)\.xml$/)?.[1] ?? 0);

async function lirePptx(octets: Uint8Array): Promise<DiapoSource[]> {
  const zip = await JSZip.loadAsync(octets);
  const presentation = await zip.file("ppt/presentation.xml")?.async("string");
  const rels = await zip.file("ppt/_rels/presentation.xml.rels")?.async("string");
  // Ordre réel des diapositives (celui de la présentation, pas celui des noms de fichiers)
  let chemins: string[] = [];
  if (presentation && rels) {
    const cibles = new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => [m[0].match(/Id="([^"]+)"/)?.[1], m[0].match(/Target="([^"]+)"/)?.[1]]));
    chemins = [...presentation.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)]
      .map((m) => cibles.get(m[1]))
      .filter((t): t is string => Boolean(t))
      .map((t) => `ppt/${t.replace(/^\/?ppt\//, "").replace(/^\.\.\//, "")}`);
  }
  if (!chemins.length) chemins = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => numeroDe(a) - numeroDe(b));
  const diapos: DiapoSource[] = [];
  for (const [i, chemin] of chemins.entries()) {
    const xml = await zip.file(chemin)?.async("string");
    if (!xml) continue;
    const relsDiapo = await zip.file(chemin.replace(/slides\/(slide\d+\.xml)$/, "slides/_rels/$1.rels"))?.async("string");
    const cibleNotes = relsDiapo?.match(/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/)?.[1];
    const notesXml = cibleNotes ? await zip.file(`ppt/notesSlides/${cibleNotes}`)?.async("string") : undefined;
    // Dans les notes, on retire le numéro de diapositive (espace réservé « sldNum »)
    const notes = notesXml ? texteXml(notesXml.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?type="sldNum"[\s\S]*?<\/p:sp>/g, "")) : "";
    diapos.push({ numero: i + 1, texte: texteXml(xml), notes });
  }
  return diapos;
}

async function lirePdf(octets: Uint8Array): Promise<DiapoSource[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(octets)), { mergePages: false });
  return text.map((t, i) => ({ numero: i + 1, texte: t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), notes: "" }));
}

/** Document Word : découpé en sections d'environ 1 500 caractères, aux fins de paragraphe. */
async function lireDocx(octets: Uint8Array): Promise<DiapoSource[]> {
  const { default: mammoth } = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(octets) });
  return enSections(value);
}

/** Texte brut (notes .txt ou .md), en UTF-8. */
function lireTexte(octets: Uint8Array): DiapoSource[] {
  return enSections(new TextDecoder("utf-8").decode(octets).replace(/^\uFEFF/, ""));
}

/** Découpe un texte en sections d'environ 1 500 caractères, aux fins de paragraphe. */
export function enSections(value: string): DiapoSource[] {
  const sections: string[] = [];
  let courante = "";
  for (const para of value.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    if (courante.length + para.length > 1500 && courante) {
      sections.push(courante);
      courante = "";
    }
    courante += (courante ? "\n" : "") + para;
  }
  if (courante) sections.push(courante);
  return sections.map((texte, i) => ({ numero: i + 1, texte, notes: "" }));
}

/** Lit le support du formateur ; erreur claire s'il n'en sort aucun texte. */
export async function lireSupport(nom: string, octets: Uint8Array): Promise<{ diapos: DiapoSource[]; tronque: boolean }> {
  const ext = extensionSource(nom);
  if (!ext) throw new ErreurSource("Ce format ne peut pas servir de base : déposez le cours en PowerPoint (.pptx), PDF, Word (.docx) ou texte (.txt, .md).");
  let diapos: DiapoSource[];
  try {
    diapos = ext === "pptx" ? await lirePptx(octets) : ext === "pdf" ? await lirePdf(octets) : ext === "docx" ? await lireDocx(octets) : lireTexte(octets);
  } catch {
    throw new ErreurSource("Lecture du support impossible : le fichier est peut-être abîmé ou protégé par un mot de passe.");
  }
  diapos = diapos.filter((d) => d.texte || d.notes);
  if (!diapos.length || diapos.reduce((s, d) => s + d.texte.length + d.notes.length, 0) < 50) {
    throw new ErreurSource("Aucun texte lisible dans ce support (diapositives en images ?) : déposez une version avec du texte.");
  }
  let total = 0;
  const gardees = diapos.filter((d) => (total += d.texte.length + d.notes.length) <= TEXTE_MAX);
  return { diapos: gardees.length ? gardees : diapos.slice(0, 1), tronque: gardees.length < diapos.length };
}

/** Texte du support tel qu'il est donné au modèle. */
export function texteSource(s: Pick<SourceSupport, "nom" | "diapos">): string {
  const corps = s.diapos
    .map((d) => `--- Diapositive ou page ${d.numero} ---\n${d.texte}${d.notes ? `\n[Notes du formateur] ${d.notes}` : ""}`)
    .join("\n\n");
  return `<support_formateur fichier="${s.nom.replace(/"/g, "'")}">\n${corps}\n</support_formateur>`;
}
