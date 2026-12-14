import JSZip from "jszip";

/**
 * Écriture d'un classeur .xlsx minimal, sans dépendance de plus que JSZip : une ou plusieurs
 * feuilles, en-tête de tableau en gras sur fond coloré et figé, largeurs de colonnes, texte
 * renvoyé à la ligne, et une ligne de pied (moyennes) en gras dont les cellules peuvent porter
 * une formule accompagnée de sa valeur calculée (lue telle quelle par les outils qui n'évaluent pas).
 *
 * Une feuille peut aussi commencer par un préambule (lignes « libellé : valeur » au-dessus du
 * tableau, comme le cartouche du déroulé type).
 */
export type Cellule = string | number | null | { formule: string; valeur: number | null };
export type Feuille = {
  nom: string;
  colonnes: { titre: string; largeur?: number }[];
  lignes: Cellule[][];
  pied?: Cellule[];
  preambule?: Cellule[][];
};

const echapper = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    // caractères de contrôle interdits en XML
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

/** « A », « B »… « Z », « AA »… */
export function lettreColonne(i: number): string {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

// Styles : 0 normal (renvoi à la ligne), 1 en-tête, 2 pied, 3 libellé en gras
const STYLE = { normal: 0, entete: 1, pied: 2, libelle: 3 };

function cellule(c: Cellule, ref: string, style: number): string {
  if (c === null || c === "") return style ? `<c r="${ref}" s="${style}"/>` : "";
  if (typeof c === "number") return `<c r="${ref}" s="${style}"><v>${c}</v></c>`;
  if (typeof c === "object") {
    return `<c r="${ref}" s="${style}"><f>${echapper(c.formule)}</f>${c.valeur === null ? "" : `<v>${c.valeur}</v>`}</c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${echapper(c)}</t></is></c>`;
}

function ligne(valeurs: Cellule[], n: number, style: number | ((i: number) => number)): string {
  const s = typeof style === "number" ? () => style : style;
  return `<row r="${n}">${valeurs.map((v, i) => cellule(v, `${lettreColonne(i)}${n}`, s(i))).join("")}</row>`;
}

function feuilleXml(f: Feuille): string {
  const largeur = f.colonnes.length;
  const derniereCol = lettreColonne(largeur - 1);
  const preambule = f.preambule ?? [];
  // Une ligne vide sépare le préambule du tableau
  const ligneEntete = preambule.length ? preambule.length + 2 : 1;
  const xml: string[] = preambule.map((l, i) => ligne(l, i + 1, (c) => (c === 0 ? STYLE.libelle : STYLE.normal)));
  xml.push(ligne(f.colonnes.map((c) => c.titre), ligneEntete, STYLE.entete));
  f.lignes.forEach((l, i) => xml.push(ligne(l, ligneEntete + 1 + i, STYLE.normal)));
  if (f.pied) xml.push(ligne(f.pied, ligneEntete + 1 + f.lignes.length, STYLE.pied));

  const cols = f.colonnes
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largeur ?? 14}" customWidth="1"/>`)
    .join("");
  const volet = `<pane ySplit="${ligneEntete}" topLeftCell="A${ligneEntete + 1}" activePane="bottomLeft" state="frozen"/>`;
  // Filtre automatique sur la ligne d'en-tête du tableau
  const filtre = `<autoFilter ref="A${ligneEntete}:${derniereCol}${ligneEntete + f.lignes.length}"/>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${volet}</sheetView></sheetViews><cols>${cols}</cols><sheetData>${xml.join("")}</sheetData>${filtre}</worksheet>`;
}

/** Noms de feuilles : 31 caractères au plus, sans caractères interdits, uniques. */
function nomsFeuilles(feuilles: Feuille[]): string[] {
  const vus = new Set<string>();
  return feuilles.map((f, i) => {
    let nom = f.nom.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || `Feuille ${i + 1}`;
    while (vus.has(nom.toLowerCase())) nom = `${nom.slice(0, 28)} ${i + 1}`;
    vus.add(nom.toLowerCase());
    return nom;
  });
}

export async function classeurXlsx(f: Feuille | Feuille[]): Promise<Uint8Array> {
  const feuilles = Array.isArray(f) ? f : [f];
  if (!feuilles.length) throw new Error("Un classeur contient au moins une feuille.");
  const noms = nomsFeuilles(feuilles);

  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  zip.file(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${noms.map((nom, i) => `<sheet name="${echapper(nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${feuilles.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  zip.file(
    "xl/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F1C3F"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4ABBF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>`,
  );
  feuilles.forEach((feuille, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, feuilleXml(feuille)));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
