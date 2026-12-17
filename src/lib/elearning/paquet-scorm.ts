import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { pageLecteur, type CoursLecteur } from "./lecteur";
import { FICHIERS_LECTEUR, manifeste12 } from "./scorm";

/** Dossier des fichiers du lecteur (embarqué dans la fonction : voir next.config.ts). */
const DOSSIER = path.join(process.cwd(), "public", "elearning-lecteur");

/**
 * Paquet SCORM 1.2 autonome : `imsmanifest.xml` à la racine, la page du module, le lecteur,
 * la liaison SCORM, la feuille de style, la police et le logo. Aucun appel réseau, aucune clé,
 * aucune donnée interne (seulement le contenu du cours et les mentions légales).
 */
export async function paquetScorm12(c: CoursLecteur): Promise<Uint8Array> {
  // Ni identifiant de base de données ni adresse interne dans le paquet : des identifiants lisibles
  const cours: CoursLecteur = {
    ...c, id: `esme-${c.id.slice(0, 8)}`, apercu: false,
    modules: c.modules.map((m) => ({ ...m, ecrans: m.ecrans.map((e) => ({ ...e, id: e.ident })) })),
  };
  const fichiers: Record<string, Uint8Array> = {};
  for (const f of FICHIERS_LECTEUR) fichiers[f] = new Uint8Array(await readFile(path.join(DOSSIER, f)));
  fichiers["index.html"] = strToU8(pageLecteur(cours, "", { scorm: true }));
  const liste = ["index.html", ...FICHIERS_LECTEUR];
  fichiers["imsmanifest.xml"] = strToU8(manifeste12({ identifiant: cours.id, titre: c.titre, seuil: c.seuil, fichiers: liste }));
  // Date fixe : deux exports du même contenu donnent le même fichier
  return zipSync(fichiers, { level: 9, mtime: new Date("2026-01-01T00:00:00Z") });
}
