/**
 * Relecture critique du module par l'IA (section 8 B du cahier des charges) : un appel séparé
 * de ceux qui ont produit le contenu, avec le modèle de conception. Grille des quatre piliers de
 * Dehaene, alignement objectifs / activités / évaluations, signature pédagogique, regards du
 * métier et du formateur, test d'intérêt et test de différence. Elle conseille, elle ne
 * modifie rien et ne lève aucun point « à vérifier ». Schéma et fonctions pures, testés.
 */
import * as z from "zod/v4";
import { LIBELLES_GENRE } from "./activites";
import type { CoursLecteur } from "./lecteur";
import { LIBELLES_ACTIVITE, type TypeActivite } from "./regles";
import { couverture, identifiantEcran, type Ecran, type Storyboard } from "./storyboard";
import type { PointQualite } from "./qualite";

export const PILIERS = ["attention", "engagement", "retour", "consolidation"] as const;
export const LIBELLES_PILIER: Record<(typeof PILIERS)[number], string> = {
  attention: "Attention",
  engagement: "Engagement actif",
  retour: "Retour sur l’erreur",
  consolidation: "Consolidation",
};
export const PRINCIPES = ["maitrise", "terrain", "operationnalite", "learning_by_doing", "action_analyse", "impact_durable"] as const;
export const LIBELLES_PRINCIPE: Record<(typeof PRINCIPES)[number], string> = {
  maitrise: "Maîtrise",
  terrain: "Terrain",
  operationnalite: "Opérationnalité",
  learning_by_doing: "Learning by doing",
  action_analyse: "Action + analyse",
  impact_durable: "Impact durable",
};
const VERDICTS = ["oui", "en_partie", "non"] as const;
export const LIBELLES_VERDICT: Record<(typeof VERDICTS)[number], string> = { oui: "Oui", en_partie: "En partie", non: "Non" };

export const RelectureIA = z.object({
  synthese: z.string().describe("Verdict d’ensemble en 3 à 5 phrases : ce qui est solide, ce qui doit changer avant la mise en ligne"),
  dehaene: z.array(z.object({
    pilier: z.enum(PILIERS),
    note: z.number().int().describe("De 1 (absent) à 4 (exemplaire)"),
    constat: z.string(),
    a_ameliorer: z.string().describe("Ce qu’il faudrait changer, concrètement ; chaîne vide si rien"),
  })).describe("Les quatre piliers, une ligne chacun"),
  alignement: z.object({
    constat: z.string().describe("Les activités font-elles pratiquer, et les évaluations mesurent-elles, chaque objectif au niveau annoncé ?"),
    ecarts: z.array(z.string()).describe("Chaque désalignement, avec l’objectif et les écrans concernés"),
  }),
  signature: z.array(z.object({
    principe: z.enum(PRINCIPES),
    respecte: z.boolean(),
    constat: z.string(),
  })).describe("Les six principes de la signature pédagogique ESME"),
  point_de_vue_metier: z.string().describe("Relecture d’un professionnel du public cible : ce qui sonne faux dans son métier, ce qu’il passerait"),
  point_de_vue_formateur: z.string().describe("Relecture du formateur du présentiel : ce qui manque ou trahit le déroulé"),
  test_interet: z.object({
    verdict: z.enum(VERDICTS),
    justification: z.string(),
  }).describe("Un professionnel pressé irait-il au bout du module, et pourquoi ?"),
  test_difference: z.object({
    verdict: z.enum(VERDICTS),
    justification: z.string(),
  }).describe("Ce module est-il propre à cette formation, ou serait-il interchangeable avec celui d’une autre formation ? « oui » = il est bien propre à celle-ci"),
  remarques: z.array(z.object({
    ecran: z.string().describe("Identifiant de l’écran (M1-E3) ; chaîne vide pour une remarque d’ensemble"),
    gravite: z.enum(["majeure", "mineure"]),
    remarque: z.string(),
    proposition: z.string().describe("Ce qu’il faudrait écrire ou faire à la place"),
  })).describe("Remarques précises, les majeures d’abord ; 15 au plus"),
});
export type RelectureIA = z.infer<typeof RelectureIA>;
export type Relecture = RelectureIA & { modele: string; le: string; par: string };

/** Garde-fous sur la sortie : identifiants d'écran connus, piliers et principes sans doublon. */
export function verifierRelecture(r: RelectureIA, idents: readonly string[]): RelectureIA {
  const connus = new Set(idents);
  const unique = <T, K>(l: T[], cle: (x: T) => K) => l.filter((x, i) => l.findIndex((y) => cle(y) === cle(x)) === i);
  return {
    ...r,
    dehaene: unique(r.dehaene, (d) => d.pilier).map((d) => ({ ...d, note: Math.min(4, Math.max(1, Math.round(d.note))) }))
      .sort((a, b) => PILIERS.indexOf(a.pilier) - PILIERS.indexOf(b.pilier)),
    signature: unique(r.signature, (s) => s.principe).sort((a, b) => PRINCIPES.indexOf(a.principe) - PRINCIPES.indexOf(b.principe)),
    remarques: r.remarques
      .map((x) => ({ ...x, ecran: connus.has(x.ecran.trim().toUpperCase()) ? x.ecran.trim().toUpperCase() : "" }))
      .sort((a, b) => (a.gravite === b.gravite ? 0 : a.gravite === "majeure" ? -1 : 1))
      .slice(0, 15),
  };
}

const ligne = (t: string) => t.replace(/\s+/g, " ").trim();

/**
 * Le module complet à relire : scénario, couverture des objectifs, chaque écran avec son
 * activité, et les points des contrôles automatiques (pour ne pas les répéter).
 */
export function messageRelecture(args: {
  objectifs: readonly string[];
  storyboard: Storyboard;
  ecrans: (Ecran & { activite?: unknown })[];
  cours: CoursLecteur;
  controles: PointQualite[];
}): string {
  const ecrans = [...args.ecrans].sort((a, b) => a.module - b.module || a.ordre - b.ordre);
  const cv = couverture(args.objectifs, ecrans);
  const parModule = args.cours.modules.map((m, i) => `Module ${i + 1} — ${m.titre} (${m.duree_min} min calculées)
Objectif opérationnel : ${m.objectif_operationnel}
${ecrans.filter((e) => e.module === i + 1).map((e) => {
    const c = e.contenu;
    const a = args.cours.modules[i].ecrans.find((x) => x.id === e.id)?.activite ?? null;
    return `[${identifiantEcran(e)}] ${c.titre} · ${LIBELLES_ACTIVITE[c.type_activite as TypeActivite] ?? c.type_activite} · évaluation : ${c.evaluation} · objectif ${c.objectif} · S${c.sequence}
Intention : ${ligne(c.intention)}
Affiché : ${ligne(c.contenu)}
${a ? `Activité (${LIBELLES_GENRE[a.genre]}) : ${JSON.stringify(a)}` : "Activité : aucune"}${c.sources.length ? `\nSources : ${c.sources.join(" ; ")}` : ""}`;
  }).join("\n\n")}`).join("\n\n");
  return `<module_a_relire>
Fil rouge : ${args.storyboard.fil_rouge ? `${args.storyboard.fil_rouge.titre} — ${ligne(args.storyboard.fil_rouge.situation)}` : "aucun"}
Évaluation prévue : ${args.storyboard.evaluation ? `positionnement : ${args.storyboard.evaluation.positionnement || "aucun"} ; finale : ${args.storyboard.evaluation.finale}` : "non précisée"}
Durée calculée : ${args.cours.duree_min} min

Couverture des objectifs :
${cv.map((c) => `${c.numero}. ${c.objectif} — travaillé par ${c.ecrans.join(", ") || "aucun écran"} ; évalué : formative ${c.formative}, finale ${c.finale}`).join("\n")}

${parModule}
</module_a_relire>

<controles_automatiques_deja_signales>
${args.controles.length ? args.controles.map((p) => `- ${p.niveau === "bloquant" ? "[bloquant] " : ""}${p.message}`).join("\n") : "Aucun."}
</controles_automatiques_deja_signales>

<demande>
Tu relis ce module e-learning en critique exigeant, séparément de ceux qui l’ont écrit. Tu ne le réécris pas : tu dis ce qui ne va pas et ce qu’il faudrait faire.
1. Grille des quatre piliers de Dehaene (attention, engagement actif, retour sur l’erreur, consolidation) : note de 1 à 4, constat, à améliorer.
2. Alignement constructif (Biggs) : chaque objectif est-il pratiqué et évalué au niveau annoncé ? Liste les écarts.
3. Les six principes de la signature pédagogique : respecté ou non, et pourquoi.
4. Le regard d’un professionnel du public cible, puis celui du formateur du présentiel.
5. Test d’intérêt : un professionnel pressé irait-il au bout ? Test de différence : ce module est-il propre à cette formation ?
6. Des remarques précises, rattachées à un écran (M1-E3) quand c’est possible, les majeures d’abord (15 au plus).
Ne répète pas les contrôles automatiques déjà signalés. N’invente aucun fait ; un fait douteux du module est une remarque (« à vérifier par une personne »), jamais une correction.
</demande>`;
}
