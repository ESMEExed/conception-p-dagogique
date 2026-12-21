import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { Fiche } from "@/lib/fiche/schema";
import type { Deroule } from "@/lib/pipeline/schemas";
import { blocsADetailler, DetailBlocIA, estPauseDeroule, fusionnerDetail } from "@/lib/deroule/detail";
import { clientIA, optionsRepli, ErreurIA } from "./client";
import { signaturePedagogique, type BlocSysteme } from "./prompts";

export const REGLES_DETAIL = `Tu es ingénieur pédagogique senior chez ESME Executive Education. On te confie une fiche programme et son déroulé pédagogique, dont les séquences sont trop vagues. Tu les détailles, un bloc à la fois, pour qu'un formateur expert puisse animer et qu'un concepteur puisse en tirer un cours ou un e-learning sans rien deviner.

CE QUE TU ÉCRIS POUR CHAQUE SÉQUENCE
- Contenus : les notions réellement enseignées, une par ligne, avec le vocabulaire exact du domaine : définitions, règles, méthodes et leurs étapes, critères de choix, exemples tirés du métier du public, erreurs fréquentes. Jamais un intitulé creux (« Points clés du module », « Mise en pratique », « Notions de base »).
- Méthodes : le déroulement concret. L'apport (ce qui est expliqué, avec quel support), puis l'activité : consigne exacte, données ou documents fournis, organisation (seul, binôme, sous-groupe), durée, production attendue, puis la correction ou le débriefing.
- Sous-objectifs : 2 à 4, un par ligne, verbe d'action observable.
- Ressources : un par ligne.
- Évaluation : ce qui est observé ou corrigé, et le critère de réussite.

RÈGLES
- Tu ne changes ni les horaires, ni les durées, ni l'objectif général, ni l'ordre des séquences : tu ne rends que le texte détaillé, séquence par séquence, avec son numéro.
- Tout vient de la fiche (programme, objectifs, public, méthodes) et du métier visé. Reste dans le sujet de la formation. Une séquence d'ouverture, de rappel ou de clôture reste courte mais devient précise (quelles questions de rappel, quel contenu de synthèse, quel plan d'action).
- N'invente ni chiffre, ni norme, ni texte de loi, ni entreprise, ni outil dont tu n'es pas sûr ; si un repère chiffré est utile mais incertain, écris « à vérifier ». Ne décris pas l'interface d'un logiciel précis que la fiche ne nomme pas.
- Pédagogie active : au moins la moitié du temps du bloc en activité (cas, mise en situation, atelier, simulation).
- Aucune activité ne suppose un plateau technique, sauf en fabrication additive : sinon écris « via partenaire / site employeur ».
- Vouvoiement, phrases sobres, apostrophes typographiques (’). N'écris jamais l'expression « argent public ».`;

async function systeme(): Promise<BlocSysteme[]> {
  return [
    { type: "text", text: REGLES_DETAIL },
    { type: "text", text: `<signature_pedagogique>\n${await signaturePedagogique()}\n</signature_pedagogique>`, cache_control: { type: "ephemeral" } },
  ];
}

/** Contexte commun à tous les blocs (mis en cache) : la fiche et le déroulé complet. */
export const contexteDetail = (fiche: Fiche, deroule: Deroule) =>
  `<fiche>\n${JSON.stringify(fiche, null, 2)}\n</fiche>\n\n<deroule>\n${JSON.stringify(deroule, null, 2)}\n</deroule>`;

/** Demande pour un bloc : ses séquences numérotées (les pauses sont exclues). */
export function demandeDetail(deroule: Deroule, bloc: number): string {
  const b = deroule.blocs[bloc];
  const lignes = b.lignes
    .map((l, i) => ({ l, n: i + 1 }))
    .filter(({ l }) => !estPauseDeroule(l))
    .map(({ l, n }) => `Séquence ${n} (${l.horaire || "sans horaire"}, ${String(l.duree_heures).replace(".", ",")} h) — ${l.objectif_general}\n${JSON.stringify(l, null, 1)}`)
    .join("\n\n");
  return `<demande>\nDétaille chacune des séquences du bloc « ${b.titre} », et elles seules, avec leur numéro :\n\n${lignes}\n</demande>`;
}

async function detaillerBloc(fiche: Fiche, deroule: Deroule, bloc: number, modele: string) {
  const message = await clientIA()
    .beta.messages.stream({
      model: modele,
      max_tokens: 32000,
      ...optionsRepli(modele),
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: betaZodOutputFormat(DetailBlocIA) },
      system: await systeme(),
      messages: [{
        role: "user",
        content: [
          { type: "text", text: contexteDetail(fiche, deroule), cache_control: { type: "ephemeral" } },
          { type: "text", text: demandeDetail(deroule, bloc) },
        ],
      }],
    })
    .finalMessage();
  if (message.stop_reason === "refusal") throw new ErreurIA("Le modèle a décliné cette demande.", "refus");
  if (message.stop_reason === "max_tokens") throw new ErreurIA("Le détail du déroulé a été tronqué.", "tronque");
  if (!message.parsed_output) throw new ErreurIA("Le détail rendu ne respecte pas le format attendu.", "format");
  return { sortie: message.parsed_output, modele: message.model };
}

/**
 * Détaille tout le déroulé, bloc par bloc (modèle des tâches courantes). Le premier bloc écrit
 * le cache (fiche + déroulé), les suivants sont rédigés en parallèle et le relisent.
 */
export async function detaillerDeroule(fiche: Fiche, deroule: Deroule, modele: string): Promise<{ deroule: Deroule; detaillees: number; modele: string }> {
  const blocs = blocsADetailler(deroule);
  if (!blocs.length) throw new ErreurIA("Le déroulé ne contient aucune séquence à détailler.", "format");
  const [premier, ...autres] = blocs;
  const r0 = await detaillerBloc(fiche, deroule, premier, modele);
  const reste = await Promise.all(autres.map((b) => detaillerBloc(fiche, deroule, b, modele)));
  let courant = deroule;
  let detaillees = 0;
  [r0, ...reste].forEach((r, i) => {
    const f = fusionnerDetail(courant, blocs[i], r.sortie);
    courant = f.deroule;
    detaillees += f.detaillees;
  });
  return { deroule: courant, detaillees, modele: r0.modele };
}
