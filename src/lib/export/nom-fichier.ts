/** En-tête Content-Disposition avec un nom de fichier lisible (UTF-8) et un repli ASCII. */
export function enTeteTelechargement(base: string, extension: string): string {
  const propre = base.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "fiche";
  const ascii = propre.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/"/g, "");
  return `attachment; filename="${ascii}.${extension}"; filename*=UTF-8''${encodeURIComponent(`${propre}.${extension}`)}`;
}
