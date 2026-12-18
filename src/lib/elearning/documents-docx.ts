import "server-only";
import { BorderStyle, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, WidthType, convertMillimetersToTwip } from "docx";
import type { Mentions } from "@/components/fiche-catalogue";
import { briquesDocx } from "@/lib/export/livrables-docx";
import { LIBELLES_ACTIVITE, duree, type TypeActivite } from "./regles";
import {
  LIBELLES_EVALUATION, LIBELLES_MOUVEMENT, couverture, dureeEcran, identifiantEcran, type Ecran, type Storyboard,
} from "./storyboard";
import type { Capsule, FicheDistance, GuideMiseEnLigne } from "./documents";

const { r, p, puce, titreRubrique, encadre, document, Packer, LARGEUR_MM, couleurs } = briquesDocx;
const LIGNE = { style: BorderStyle.SINGLE, size: 4, color: "E5D5CB" };

/** Tableau simple aux couleurs ESME : ligne d'en-tête sur fond sable, largeurs en millimètres. */
function tableau(entetes: string[], lignes: string[][], largeursMm: number[]) {
  const total = largeursMm.reduce((a, b) => a + b, 0);
  const largeurs = largeursMm.map((l) => convertMillimetersToTwip((l / total) * LARGEUR_MM));
  const cellule = (t: string, entete: boolean, i: number) =>
    new TableCell({
      children: t.split("\n").map((x) => p([r(x, { gras: entete, taille: 9, couleur: entete ? couleurs.NUIT : undefined })], { apres: 40 })),
      width: { size: largeurs[i], type: WidthType.DXA },
      shading: entete ? { fill: couleurs.SABLE, type: ShadingType.CLEAR, color: "auto" } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
    });
  return new Table({
    rows: [
      new TableRow({ children: entetes.map((t, i) => cellule(t, true, i)), tableHeader: true }),
      ...lignes.map((l) => new TableRow({ children: l.map((t, i) => cellule(t, false, i)), cantSplit: true })),
    ],
    width: { size: convertMillimetersToTwip(LARGEUR_MM), type: WidthType.DXA },
    columnWidths: largeurs,
    layout: TableLayoutType.FIXED,
    borders: { top: LIGNE, bottom: LIGNE, left: LIGNE, right: LIGNE, insideHorizontal: LIGNE, insideVertical: LIGNE },
  });
}

const champ = (libelle: string, texte: string) => (texte.trim() ? [p([r(`${libelle} : `, { gras: true, couleur: couleurs.BLEU }), r(texte.trim())])] : []);
const lignesTexte = (t: string) => t.split("\n").filter((x) => x.trim()).map((x) => p([r(x)]));
const enBuffer = async (d: ReturnType<typeof document>) => Buffer.from(await Packer.toBuffer(d));

type EnTete = { titre: string; reference: string | null; mentions: Mentions };

/** Storyboard complet : scénario, couverture des objectifs, puis chaque écran, module par module. */
export async function storyboardVersDocx(d: EnTete & { objectifs: string[]; sb: Storyboard; ecrans: Ecran[]; motsParMinute: number }) {
  const modules = d.sb.modules ?? [];
  const corps: (Paragraph | Table)[] = [];
  corps.push(titreRubrique("Scénario d’ensemble", 0));
  if (d.sb.fil_rouge) corps.push(...champ("Fil conducteur", `${d.sb.fil_rouge.titre}. ${d.sb.fil_rouge.situation}`));
  corps.push(...champ("Positionnement", d.sb.evaluation?.positionnement || "aucun"));
  corps.push(...champ("Évaluation finale", d.sb.evaluation?.finale ?? ""));
  corps.push(...champ("Ancrage après le module", d.sb.ancrage ?? ""));
  const total = d.ecrans.reduce((s, e) => s + dureeEcran(e.contenu, d.motsParMinute), 0);
  corps.push(...champ("Durée calculée", `${duree(total)} (lecture à ${d.motsParMinute} mots par minute, temps de chaque activité, médias)`));

  corps.push(titreRubrique("Objectifs et couverture"));
  corps.push(tableau(
    ["Objectif", "Écrans", "Évaluation"],
    couverture(d.objectifs, d.ecrans).map((c) => [
      `${c.numero}. ${c.objectif}`,
      c.ecrans.join(", ") || "—",
      [c.positionnement && `positionnement ${c.positionnement}`, c.formative && `formative ${c.formative}`, c.finale && `finale ${c.finale}`].filter(Boolean).join(" · ") || "aucune",
    ]),
    [95, 45, 40],
  ));

  modules.forEach((m, i) => {
    const n = i + 1;
    const ecrans = d.ecrans.filter((e) => e.module === n).sort((a, b) => a.ordre - b.ordre);
    const min = ecrans.reduce((s, e) => s + dureeEcran(e.contenu, d.motsParMinute), 0);
    corps.push(titreRubrique(`Module ${n} · ${m.titre}`));
    corps.push(...champ("Objectif opérationnel", m.objectif_operationnel));
    corps.push(...champ("Durée", `${duree(min)} calculée (${m.duree_visee_min} min visées)`));
    corps.push(...champ("Rappel actif", m.rappel_actif));
    corps.push(...champ("Production", m.production));
    corps.push(...champ("Intention", m.intention));
    for (const e of ecrans) {
      const c = e.contenu;
      const tete = `${identifiantEcran(e)} · ${c.titre}`;
      const meta = [
        LIBELLES_MOUVEMENT[c.mouvement], LIBELLES_ACTIVITE[c.type_activite as TypeActivite] ?? c.type_activite, LIBELLES_EVALUATION[c.evaluation],
        `S${c.sequence}`, `objectif ${c.objectif}`, duree(dureeEcran(c, d.motsParMinute)),
      ].join(" · ");
      corps.push(new Paragraph({ children: [], spacing: { after: 60 } }));
      corps.push(encadre([
        p([r(tete, { gras: true, couleur: couleurs.NUIT, taille: 11 })], { apres: 40 }),
        p([r(meta, { couleur: couleurs.BLEU, taille: 9 })]),
        ...champ("Intention", c.intention),
        ...(c.contenu.trim() ? [p([r("Ce que voit l’apprenant :", { gras: true, couleur: couleurs.BLEU })], { apres: 40 }), ...lignesTexte(c.contenu)] : []),
        ...(c.reponses.trim() ? [p([r("Réponses et feedbacks :", { gras: true, couleur: couleurs.BLEU })], { apres: 40 }), ...lignesTexte(c.reponses)] : []),
        ...champ("Média", c.medias),
        ...champ("Branchements", c.branchements),
        ...champ("Sources", c.sources.join(" ; ")),
        ...(e.a_verifier.length
          ? [p([r("À vérifier : ", { gras: true, couleur: couleurs.FRAMBOISE }), r(e.a_verifier.map((x) => `${x.texte}${x.leve_par ? ` (vérifié par ${x.leve_par})` : ""}`).join(" ; "))])]
          : []),
        ...(e.modifie_main ? [p([r("Écran corrigé à la main.", { italique: true, taille: 9 })])] : []),
      ]));
    }
  });
  return enBuffer(document(`Storyboard : ${d.titre}`, "Module e-learning · storyboard", d.reference, d.mentions, corps));
}

/** Fiche d'information de la formation à distance (article D. 6313-3-1 du Code du travail). */
export async function ficheDistanceVersDocx(f: FicheDistance, d: { mentions: Mentions }) {
  const corps: (Paragraph | Table)[] = [
    p([r("Information remise avant l’entrée en formation, conformément à l’article D. 6313-3-1 du Code du travail (formation réalisée en tout ou partie à distance).", { italique: true })]),
    ...champ("Format", f.format),
    ...champ("Durée moyenne estimée des activités à distance", f.duree_totale),
    titreRubrique("1. Assistance technique et pédagogique"),
    ...champ("Assistance technique", f.assistance.technique),
    ...champ("Assistance pédagogique", f.assistance.pedagogique),
    ...champ("Délai de réponse", f.assistance.delai),
    titreRubrique("2. Activités pédagogiques à distance et durée moyenne estimée"),
    tableau(["Module", "Objectif opérationnel", "Activités", "Durée estimée"], f.activites.map((a) => [a.module, a.objectif, a.activites, a.duree]), [45, 60, 50, 22]),
    titreRubrique("3. Évaluations"),
    ...f.evaluations.map((e) => puce(e)),
    titreRubrique("4. Modalités d’accès et de suivi"),
    ...f.modalites.map((m) => puce(m)),
    titreRubrique("Accessibilité et handicap"),
    p([r(`Référente handicap : ${d.mentions.referente_handicap}${d.mentions.contact_handicap ? ` (${d.mentions.contact_handicap})` : ""}. Contactez-la avant l’entrée en formation pour étudier les adaptations nécessaires.`)]),
    p([r(`Organisme de formation enregistré sous le numéro ${d.mentions.nda}. ${d.mentions.nda_mention}`, { taille: 9 })], { avant: 200 }),
  ];
  return enBuffer(document(`Formation à distance : ${f.titre}`, "Fiche d’information (art. D. 6313-3-1)", f.reference, d.mentions, corps));
}

/** Capsules d'ancrage J+3, J+10, J+30, prêtes à envoyer ou à publier. */
export async function capsulesVersDocx(capsules: Capsule[], d: EnTete & { ancrage?: string }) {
  const corps: (Paragraph | Table)[] = [
    p([r("Trois rappels espacés après le module, à envoyer par courriel ou à publier sur la plateforme. Chacun prend quelques minutes ; les réponses restent à l’apprenant.", { italique: true })]),
    ...champ("Ancrage prévu au storyboard", d.ancrage ?? ""),
  ];
  capsules.forEach((c, i) => {
    corps.push(titreRubrique(`${c.titre} · ${c.duree_min} min`, i === 0 ? 160 : 320));
    corps.push(p([r(c.intention, { couleur: couleurs.BLEU })]));
    for (const b of c.blocs) {
      corps.push(new Paragraph({ children: [], spacing: { after: 40 } }));
      corps.push(encadre([p([r(b.titre, { gras: true, couleur: couleurs.NUIT })], { apres: 60 }), ...b.lignes.map((l) => p([r(l)]))]));
    }
  });
  return enBuffer(document(`Capsules d’ancrage : ${d.titre}`, "Module e-learning · J+3, J+10, J+30", d.reference, d.mentions, corps));
}

/** Guide de mise en ligne du paquet SCORM. */
export async function guideVersDocx(g: GuideMiseEnLigne, d: EnTete) {
  const corps: (Paragraph | Table)[] = [];
  g.sections.forEach((s, i) => {
    corps.push(titreRubrique(s.titre, i === 0 ? 0 : 240));
    for (const l of s.lignes) corps.push(puce(l));
  });
  return enBuffer(document(`Mise en ligne : ${d.titre}`, "Module e-learning · guide de mise en ligne", d.reference, d.mentions, corps));
}
