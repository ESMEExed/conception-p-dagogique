/**
 * Export SCORM 1.2 du module e-learning : manifeste, choix du contenu (tout le module ou un
 * module seul), contrôles avant export. Fonctions pures, testées. Le paquet lui-même est
 * assemblé par `paquet-scorm.ts` (lecture des fichiers du lecteur).
 */
import type { CoursLecteur } from "./lecteur";

/** Limite de `cmi.suspend_data` en SCORM 1.2. */
export const LIMITE_SUSPEND_12 = 4096;
/** Limite minimale garantie de `cmi.suspend_data` en SCORM 2004 (3e édition). */
export const LIMITE_SUSPEND_2004 = 64000;

export const VERSIONS_SCORM = ["12", "2004"] as const;
export type VersionScorm = (typeof VERSIONS_SCORM)[number];
export const LIBELLES_VERSION: Record<VersionScorm, string> = { "12": "SCORM 1.2", "2004": "SCORM 2004 (3e édition)" };
export const limiteSuspend = (v: VersionScorm) => (v === "2004" ? LIMITE_SUSPEND_2004 : LIMITE_SUSPEND_12);

/** Fichiers du lecteur copiés dans le paquet (chemins relatifs, sans accent ni espace). */
export const FICHIERS_LECTEUR = [
  "lecteur.js",
  "suivi-scorm.js",
  "lecteur.css",
  "logo.png",
  "polices/LICENCE-OFL.txt",
  ...["latin", "latin-ext"].flatMap((j) => [400, 600, 700, 800].map((g) => `polices/kumbh-sans-${j}-${g}-normal.woff2`)),
] as const;

/** Nom de fichier sûr pour toutes les plateformes : minuscules, sans accent, sans espace. */
export function nomSur(t: string, repli = "module"): string {
  const s = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return s || repli;
}

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** Le cours réduit à un seul module (paquet par module) ; durée recalculée. */
export function coursDuModule(c: CoursLecteur, n: number): CoursLecteur {
  const m = c.modules[n - 1];
  if (!m) throw new Error(`Module ${n} introuvable.`);
  return { ...c, titre: `${c.titre} — Module ${n} : ${m.titre}`, modules: [m], duree_min: m.duree_min };
}

/** Longueur maximale de l'état enregistré (dernière page, tous les écrans notés) : même formule que le lecteur. */
export function tailleMaxSuspend(c: CoursLecteur): number {
  const ecrans = c.modules.reduce((n, m) => n + m.ecrans.length, 0);
  const pages = 2 + c.modules.length + ecrans;
  return `1.${(pages - 1).toString(36)}.`.length + ecrans;
}

export type ControleExport = { niveau: "bloquant" | "avertissement"; message: string };

/** Ce qui empêche l'export, et ce qu'il faut savoir avant de le diffuser. */
export function controlesExport(c: CoursLecteur, version: VersionScorm = "12"): ControleExport[] {
  const res: ControleExport[] = [];
  const ecrans = c.modules.flatMap((m) => m.ecrans);
  if (!ecrans.length) res.push({ niveau: "bloquant", message: "Le module n’a aucun écran." });
  const taille = tailleMaxSuspend(c);
  const limite = limiteSuspend(version);
  if (taille > limite) {
    res.push({ niveau: "bloquant", message: `La progression enregistrée pourrait atteindre ${taille} caractères, au-delà de la limite ${LIBELLES_VERSION[version]} (${limite}). Exportez module par module.` });
  }
  const sans = ecrans.filter((e) => !e.activite);
  if (sans.length) res.push({ niveau: "avertissement", message: `${sans.length} écran(s) sans activité produite (${sans.slice(0, 5).map((e) => e.ident).join(", ")}${sans.length > 5 ? "…" : ""}) : ils s’afficheront sans exercice.` });
  if (!ecrans.some((e) => e.notee)) res.push({ niveau: "avertissement", message: "Aucune activité notée : la plateforme recevra « terminé » (completed), sans score." });
  if (!c.assistance.technique && !c.assistance.pedagogique) res.push({ niveau: "avertissement", message: "Assistance technique et pédagogique à renseigner avant la mise en ligne (l’accueil l’indique sinon)." });
  // Un schéma d'écran de cours est dessiné par le lecteur : ce n'est pas un média à déposer
  const medias = ecrans.filter((e) => e.medias.trim() && !(e.activite?.genre === "media" && e.activite.fichier) && !(e.activite?.genre === "cours" && e.activite.schemas.length));
  if (medias.length) res.push({ niveau: "avertissement", message: `${medias.length} écran(s) prévoient un média au storyboard sans fichier déposé : seuls le script et la transcription figurent dans le paquet.` });
  return res;
}

/**
 * Manifeste SCORM 1.2 (`imsmanifest.xml`, à la racine) : une organisation, un SCO
 * (`index.html`), la liste de tous les fichiers, le seuil de réussite (masteryscore).
 * Les adresses du manifeste sont des noms d'espaces XML : aucune n'est appelée.
 */
export function manifeste12(o: { identifiant: string; titre: string; seuil: number; fichiers: string[] }): string {
  const id = `ESME-${o.identifiant.replace(/[^A-Za-z0-9-]/g, "")}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${xml(o.titre)}</title>
      <item identifier="ITEM-1" identifierref="SCO-1" isvisible="true">
        <title>${xml(o.titre)}</title>
        <adlcp:masteryscore>${Math.round(o.seuil)}</adlcp:masteryscore>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="SCO-1" type="webcontent" adlcp:scormtype="sco" href="index.html">
${o.fichiers.map((f) => `      <file href="${xml(f)}"/>`).join("\n")}
    </resource>
  </resources>
</manifest>
`;
}

/**
 * Manifeste SCORM 2004 3e édition (`imsmanifest.xml`, à la racine) : une organisation, un SCO
 * (`index.html`), la liste de tous les fichiers. Le SCO déclare lui-même réussite et achèvement
 * (seuil appliqué par le lecteur) ; le seuil est aussi déclaré comme objectif principal pour les
 * plateformes qui l'appliquent. Les adresses du manifeste sont des noms d'espaces XML : aucune n'est appelée.
 */
export function manifeste2004(o: { identifiant: string; titre: string; seuil: number; fichiers: string[] }): string {
  const id = `ESME-${o.identifiant.replace(/[^A-Za-z0-9-]/g, "")}`;
  const seuil = Math.max(0, Math.min(1, o.seuil / 100)).toFixed(2);
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id}" version="1.0"
  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"
  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"
  xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"
  xmlns:imsss="http://www.imsglobal.org/xsd/imsss"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>2004 3rd Edition</schemaversion>
  </metadata>
  <organizations default="ORG-1">
    <organization identifier="ORG-1">
      <title>${xml(o.titre)}</title>
      <item identifier="ITEM-1" identifierref="SCO-1" isvisible="true">
        <title>${xml(o.titre)}</title>
        <imsss:sequencing>
          <imsss:objectives>
            <imsss:primaryObjective objectiveID="PRINCIPAL" satisfiedByMeasure="false">
              <imsss:minNormalizedMeasure>${seuil}</imsss:minNormalizedMeasure>
            </imsss:primaryObjective>
          </imsss:objectives>
          <imsss:deliveryControls completionSetByContent="true" objectiveSetByContent="true"/>
        </imsss:sequencing>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="SCO-1" type="webcontent" adlcp:scormType="sco" href="index.html">
${o.fichiers.map((f) => `      <file href="${xml(f)}"/>`).join("\n")}
    </resource>
  </resources>
</manifest>
`;
}
