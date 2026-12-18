/**
 * Données et page du lecteur e-learning. Le lecteur (public/elearning-lecteur/lecteur.js et
 * lecteur.css, police et logo) est le même dans l'aperçu de Forge et dans le paquet SCORM :
 * seule la page d'entrée change (adresse de base des fichiers, mode aperçu).
 * Fonctions pures, testées.
 */
import { ActiviteIA, estNotee, type Activite } from "./activites";
import { dureeEcran, identifiantEcran, type Ecran, type Storyboard } from "./storyboard";

export type EcranLecteur = {
  id: string;
  ident: string;
  titre: string;
  contenu: string;
  evaluation: string;
  medias: string;
  activite: Activite | null;
  notee: boolean;
};

export type CoursLecteur = {
  id: string;
  titre: string;
  objectifs: string[];
  duree_min: number;
  prerequis: string[];
  assistance: { technique?: string; pedagogique?: string; delai?: string };
  mentions: { referente_handicap: string; contact_handicap: string; nda: string; nda_mention: string };
  seuil: number;
  essais: number;
  apercu: boolean;
  /** Médias déposés : adresses signées (aperçu) ou dossier du paquet (« medias/ »). */
  medias?: { base?: string; urls?: Record<string, string> };
  modules: { titre: string; objectif_operationnel: string; rappel_actif: string; production: string; duree_min: number; ecrans: EcranLecteur[] }[];
};

/** Lit une activité enregistrée ; null si elle est absente ou illisible (le lecteur l'indique en aperçu). */
export function lireActivite(v: unknown): Activite | null {
  const r = ActiviteIA.safeParse(v);
  return r.success ? r.data : null;
}

export function assemblerCours(args: {
  id: string;
  titre: string;
  objectifs: string[];
  prerequis: string[];
  storyboard: Storyboard;
  ecrans: (Ecran & { activite?: unknown })[];
  mentions: CoursLecteur["mentions"];
  assistance: CoursLecteur["assistance"];
  seuil: number;
  essais: number;
  motsParMinute: number;
  apercu: boolean;
}): CoursLecteur {
  const modules = (args.storyboard.modules ?? []).map((m, i) => {
    const ecrans = args.ecrans.filter((e) => e.module === i + 1).sort((a, b) => a.ordre - b.ordre);
    const duree = ecrans.reduce((n, e) => n + dureeEcran(e.contenu, args.motsParMinute), 0);
    return {
      titre: m.titre,
      objectif_operationnel: m.objectif_operationnel,
      rappel_actif: m.rappel_actif,
      production: m.production,
      duree_min: Math.max(1, Math.round(duree)),
      ecrans: ecrans.map((e) => {
        const activite = lireActivite(e.activite);
        return {
          id: e.id,
          ident: identifiantEcran(e),
          titre: e.contenu.titre,
          contenu: e.contenu.contenu,
          evaluation: e.contenu.evaluation,
          medias: e.contenu.medias,
          activite,
          notee: Boolean(activite && estNotee(activite)),
        };
      }),
    };
  });
  return {
    id: args.id,
    titre: args.titre,
    objectifs: args.objectifs,
    duree_min: modules.reduce((n, m) => n + m.duree_min, 0),
    prerequis: args.prerequis,
    assistance: args.assistance,
    mentions: args.mentions,
    seuil: args.seuil,
    essais: args.essais,
    apercu: args.apercu,
    modules,
  };
}

/** JSON sûr dans une balise <script> : aucun « </script> » ni commentaire HTML possible. */
export function jsonDansScript(v: unknown): string {
  return JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

const echapper = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * Page d'entrée du lecteur. `base` : adresse des fichiers du lecteur (aperçu dans Forge) ;
 * vide dans le paquet, où ils sont à côté de la page. Aucune ressource externe.
 */
export function pageLecteur(c: CoursLecteur, base = "", o: { scorm?: "12" | "2004" | false } = {}): string {
  return `<!DOCTYPE html>
<html lang="fr"${o.scorm ? ` data-scorm="${o.scorm}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${echapper(c.titre)}</title>
${base ? `<base href="${echapper(base)}">` : ""}
<link rel="stylesheet" href="lecteur.css">
</head>
<body>
<a class="evitement" href="#contenu">Aller au contenu</a>
<div class="app">
<header class="entete">
<img src="logo.png" alt="ESME Executive Education">
<div class="titre"><b>${echapper(c.titre)}</b><span>Module e-learning</span></div>
<button type="button" class="outil" id="animations" aria-pressed="false">Réduire les animations</button>
<button type="button" class="outil" id="sommaire">Sommaire</button>
</header>
<div class="progression" role="progressbar" aria-label="Écrans vus" aria-valuemin="0" aria-valuemax="${c.modules.reduce((n, m) => n + m.ecrans.length, 0)}" aria-valuenow="0"><i id="barre"></i></div>
${c.apercu ? '<p class="apercu">Aperçu de travail : rien n’est enregistré sur une plateforme.</p>' : ""}
<main id="contenu" tabindex="-1"><div id="scene"></div></main>
<nav class="pied" aria-label="Navigation dans le module">
<button type="button" class="b b2" id="prec">Précédent</button>
<span class="pos" id="pos" aria-live="polite"></span>
<button type="button" class="b b1" id="suiv">Suivant</button>
</nav>
</div>
<div id="annonce" class="sr" aria-live="polite"></div>
<script type="application/json" id="donnees-cours">${jsonDansScript(c)}</script>
${o.scorm ? '<script src="suivi-scorm.js"></script>\n' : ""}<script src="lecteur.js"></script>
</body>
</html>`;
}
