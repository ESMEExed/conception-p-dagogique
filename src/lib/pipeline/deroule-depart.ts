import { heuresDe, MOTIFS_PLATEAU, sansAccents, THEMATIQUE_PLATEAU_AUTORISE } from "@/lib/fiche/regles";
import type { Fiche } from "@/lib/fiche/schema";
import type { BlocDeroule, Deroule, LigneDeroule } from "./schemas";

/**
 * Déroulé pédagogique « de départ », construit sans IA à partir de la fiche programme,
 * au format du déroulé type ESME : bloc J-3 (test de positionnement), puis un module par
 * demi-journée (3 h 30), séquences horodatées reprenant le programme, les objectifs et les
 * méthodes de la fiche, et évaluation des acquis et de la satisfaction en fin de formation.
 *
 * Il donne à chaque formation un déroulé exportable tout de suite ; le formateur le complète
 * (activités précises, timing fin), ou l'équipe le remplace par celui du pipeline (étape 15).
 */

type Section = Fiche["programme"][number];

const QUART = 0.25;
/** Au-delà (en heures), une séquence est scindée en apports puis mise en pratique. */
const SEQUENCE_LONGUE = 1.5;
/** Début des demi-journées : 9 h le matin, 13 h 30 l'après-midi. */
const DEBUTS = [9, 13.5];

function heure(h: number): string {
  const min = Math.round(h * 60);
  return `${String(Math.floor(min / 60)).padStart(2, "0")}h${String(min % 60).padStart(2, "0")}`;
}

const libelleDemiJournee = (i: number) => (i === 0 ? "1ère demi-journée" : `${i + 1}ème demi-journée`);

/** Répartit `n` éléments en `k` groupes consécutifs de tailles équilibrées (k ≥ 1). */
export function repartir<T>(elements: T[], k: number): T[][] {
  const groupes: T[][] = Array.from({ length: k }, () => []);
  elements.forEach((e, i) => groupes[Math.min(k - 1, Math.floor((i * k) / elements.length))].push(e));
  return groupes;
}

/**
 * Séquences de contenu par module : chaque section du programme de la fiche devient une
 * séquence. S'il y a moins de sections que de demi-journées, les sections les plus riches
 * sont scindées (leurs points répartis) pour que chaque module ait un contenu.
 */
export function sequencesParModule(programme: Section[], nbModules: number): Section[][] {
  let sections = programme.filter((s) => s.titre.trim() || s.intro.trim() || s.points.length);
  if (!sections.length) sections = [{ titre: "Contenus de la formation", intro: "À préciser à partir des objectifs pédagogiques.", points: [] }];
  while (sections.length < nbModules) {
    // Scinde la section qui a le plus de points (au moins 2) ; sinon, duplique en « mise en pratique »
    let idx = -1;
    sections.forEach((s, i) => { if (s.points.length >= 2 && (idx < 0 || s.points.length > sections[idx].points.length)) idx = i; });
    if (idx < 0) {
      const s = sections[sections.length - 1];
      sections = [...sections, { titre: `${s.titre} – mise en pratique`, intro: "Application sur les situations professionnelles des participants.", points: [] }];
      continue;
    }
    const s = sections[idx];
    const [a, b] = repartir(s.points, 2);
    sections = [...sections.slice(0, idx), { ...s, points: a }, { titre: `${s.titre} (suite)`, intro: "", points: b }, ...sections.slice(idx + 1)];
  }
  return repartir(sections, nbModules);
}

const texteSection = (s: Section) =>
  [s.intro.trim(), ...s.points.map((p) => (p.label ? `${p.label} : ${p.texte}` : p.texte).trim())].filter(Boolean).join("\n");

/** Méthodes d'une séquence : activités nommées dans la section, puis les méthodes de la fiche. */
function methodesSequence(s: Section, methodesFiche: string[], i: number): string {
  const activites = s.points
    .filter((p) => /cas pratique|atelier|exercice|mise en situation|jeu de r[oô]le|simulation|travaux pratiques|d[ée]monstration/i.test(`${p.label} ${p.texte}`))
    .map((p) => (p.label ? `${p.label} : ${p.texte}` : p.texte).trim());
  const base = methodesFiche.length ? methodesFiche[i % methodesFiche.length] : "Apports ciblés illustrés d’exemples, échanges avec les participants";
  return [...activites, base].join("\n");
}

function ressources(f: Fiche, thematique: string | null): string {
  const r = ["Support de formation projeté et remis aux participants", "Paperboard, études de cas"];
  if (f.plateau_technique.necessaire && f.plateau_technique.mention) r.push(f.plateau_technique.mention);
  const brut = sansAccents(`${f.titre} ${f.plateau_technique.mention}`);
  const besoin = f.plateau_technique.necessaire || MOTIFS_PLATEAU.test(brut);
  if (thematique !== THEMATIQUE_PLATEAU_AUTORISE && besoin && !/partenaire|site employeur/.test(brut)) {
    r.push("Équipements via partenaire / site employeur");
  }
  return r.join("\n");
}

/** Répartit une durée en séquences de quarts d'heure aussi égales que possible (au moins un quart d'heure). */
function durees(total: number, n: number): number[] {
  const quarts = Math.max(n, Math.round(total / QUART));
  const base = Math.floor(quarts / n);
  return Array.from({ length: n }, (_, i) => (base + (i < quarts % n ? 1 : 0)) * QUART);
}

export function derouleDeDepart(f: Fiche, thematique: string | null = null): Deroule {
  const totalHeures = heuresDe(f.duree_jours);
  const nbModules = Math.max(1, Math.round(f.duree_jours * 2));
  const heuresModule = totalHeures / nbModules;
  const objectifs = f.objectifs.length ? f.objectifs : [f.objectif_general || f.titre];
  const groupes = sequencesParModule(f.programme, nbModules);
  const nbSequences = groupes.reduce((n, g) => n + g.length, 0);
  const res = ressources(f, thematique);

  const blocs: BlocDeroule[] = [
    {
      titre: "JOUR J - 3 jours",
      type: "avant",
      lignes: [{
        horaire: "",
        duree_heures: 0,
        objectif_general: "Situer son niveau de départ",
        sous_objectifs: "Répondre au quiz de positionnement sur les prérequis et les objectifs de la formation",
        methodes: "Quiz en ligne envoyé trois jours avant la formation",
        contenus: "Prérequis et objectifs pédagogiques de la formation",
        ressources: "Quiz",
        evaluation: "Test de positionnement",
      }],
    },
  ];

  let rangSequence = 0;
  groupes.forEach((sections, m) => {
    const premier = m === 0;
    const dernier = m === nbModules - 1;
    const ouverture = premier ? 0.5 : QUART;
    const cloture = dernier ? 0.5 : QUART;
    const contenu = Math.max(QUART * sections.length, heuresModule - ouverture - cloture);
    const dureesContenu = durees(contenu, sections.length);
    const lignes: Omit<LigneDeroule, "horaire">[] = [];

    lignes.push(premier
      ? {
          duree_heures: ouverture,
          objectif_general: "Lancer la formation et situer les attentes",
          sous_objectifs: "Présenter les objectifs et le déroulé\nExprimer ses attentes et ses situations de travail",
          methodes: "Tour de table, présentation des objectifs, retour sur le test de positionnement",
          contenus: `Objectif de la formation : ${f.objectif_general || f.titre}`,
          ressources: "Support de présentation, résultats du test de positionnement",
          evaluation: "Recueil des attentes, analyse du test de positionnement",
        }
      : {
          duree_heures: ouverture,
          objectif_general: "Réactiver les acquis du module précédent",
          sous_objectifs: "Restituer les notions clés vues précédemment",
          methodes: "Questions de rappel, synthèse par les participants",
          contenus: "Rappel des points clés du module précédent",
          ressources: "Support de formation",
          evaluation: "Questions orales de rappel",
        });

    sections.forEach((s, i) => {
      const objectif = objectifs[Math.min(objectifs.length - 1, Math.floor((rangSequence * objectifs.length) / nbSequences))];
      const sous = s.points.length
        ? s.points.slice(0, 4).map((p) => (p.label || p.texte).trim().replace(/[.:;]$/, "")).join("\n")
        : s.titre.trim();
      const sequence = {
        duree_heures: dureesContenu[i],
        objectif_general: objectif,
        sous_objectifs: sous,
        methodes: methodesSequence(s, f.methodes, rangSequence),
        contenus: [s.titre.trim(), texteSection(s)].filter(Boolean).join("\n"),
        ressources: res,
        evaluation: /cas pratique|atelier|exercice|mise en situation|simulation/i.test(texteSection(s))
          ? "Production de l’atelier corrigée collectivement, observation du formateur"
          : "Questions de compréhension, observation du formateur",
      };
      if (sequence.duree_heures >= SEQUENCE_LONGUE) {
        // Une séquence longue alterne apports puis mise en pratique (engagement actif)
        const apports = Math.ceil(sequence.duree_heures / 2 / QUART) * QUART - QUART;
        lignes.push({ ...sequence, duree_heures: apports });
        lignes.push({
          ...sequence,
          duree_heures: sequence.duree_heures - apports,
          sous_objectifs: `Appliquer : ${s.titre.trim()}`,
          methodes: "Atelier en sous-groupes sur les situations professionnelles des participants, puis restitution et correction collective",
          contenus: `Mise en pratique – ${s.titre.trim()}`,
          evaluation: "Production de l’atelier corrigée collectivement, observation du formateur",
        });
      } else {
        lignes.push(sequence);
      }
      rangSequence += 1;
    });

    lignes.push(dernier
      ? {
          duree_heures: cloture,
          objectif_general: "Évaluer les acquis et clôturer la formation",
          sous_objectifs: "Répondre au quiz d’évaluation des acquis\nFormaliser son plan d’action individuel",
          methodes: "Quiz individuel, tour de table de clôture",
          contenus: "Synthèse de la formation, plan d’action",
          ressources: "Quiz d’évaluation des acquis, questionnaire de satisfaction",
          evaluation: "Quiz d’évaluation des acquis\nQuestionnaire d’évaluation de la satisfaction",
        }
      : {
          duree_heures: cloture,
          objectif_general: "Consolider les apprentissages du module",
          sous_objectifs: "Formuler les points clés retenus",
          methodes: "Synthèse collective",
          contenus: "Points clés du module",
          ressources: "Paperboard",
          evaluation: "Synthèse orale des participants",
        });

    // Ajuste la dernière séquence de contenu pour tomber exactement sur la durée du module
    const somme = lignes.reduce((t, l) => t + l.duree_heures, 0);
    const ecart = Math.round((heuresModule - somme) * 100) / 100;
    if (ecart !== 0) lignes[lignes.length - 2].duree_heures = Math.max(QUART, Math.round((lignes[lignes.length - 2].duree_heures + ecart) * 100) / 100);

    let h = DEBUTS[m % 2];
    blocs.push({
      titre: `Jour ${Math.floor(m / 2) + 1} - Module ${m + 1} (${libelleDemiJournee(m)})`,
      type: "module",
      lignes: lignes.map((l) => {
        const debut = h;
        h += l.duree_heures;
        return { ...l, horaire: `${heure(debut)} - ${heure(h)}` };
      }),
    });
  });

  return { objectif_strategique: f.objectif_general || f.titre, blocs };
}
