// Storyboard simulé (ce que l'IA rendrait), pour les tests unitaires, en base et de bout en bout.
import type { EcranIA, ScenarioIA } from "@/lib/elearning/storyboard";

const TEXTE = "Lundi, 8 h 30. Le dossier de consultation vient d’arriver et la réponse est attendue dans dix jours. Votre directeur vous demande un premier avis avant midi : faut-il y aller ? Vous ouvrez le règlement de consultation et le cahier des charges. Repérez ce qui pourrait vous faire perdre le marché.";

function ecran(p: Partial<EcranIA> & Pick<EcranIA, "sequence" | "objectif" | "mouvement" | "type_activite" | "titre">): EcranIA {
  return {
    intention: "Faire agir l’apprenant avant toute explication.",
    contenu: TEXTE,
    reponses: "",
    evaluation: "aucune",
    medias: "",
    duree_media_min: 0,
    branchements: "",
    sources: [],
    a_verifier: [],
    ...p,
  };
}

/** Deux modules ; les séquences e-learning sont réparties, chaque objectif est travaillé et évalué. */
export function storyboardSimule(sequences: number[], nbObjectifs: number): { scenario: ScenarioIA; ecrans: EcranIA[][] } {
  const moitie = Math.max(1, Math.ceil(sequences.length / 2));
  const parModule = [sequences.slice(0, moitie), sequences.slice(moitie).length ? sequences.slice(moitie) : sequences.slice(0, 1)];
  const objectifs = Array.from({ length: nbObjectifs }, (_, i) => i + 1);
  const scenario: ScenarioIA = {
    fil_rouge: { titre: "Le marché de la métropole (cas fictif)", situation: "Une PME d’ingénierie fictive répond à son premier appel d’offres public d’envergure." },
    modules: parModule.map((seq, i) => ({
      titre: i === 0 ? "Décider d’y aller ou pas" : "Chiffrer et rédiger",
      objectif_operationnel: i === 0 ? "Rendre un avis go / no-go argumenté en 30 minutes." : "Produire un chiffrage défendable.",
      objectifs,
      sequences: seq,
      duree_visee_min: 15,
      rappel_actif: i === 0 ? "" : "Quels sont les trois critères qui ont fait pencher votre avis go / no-go ?",
      production: i === 0 ? "Grille go / no-go remplie" : "Note de chiffrage",
      intention: "Accroche sur le dossier, première décision, éclairage de l’expert, puis cas complet.",
    })),
    evaluation: { positionnement: "Trois situations pour situer son niveau.", finale: "Cas complet noté, au niveau « appliquer »." },
    ancrage: "Rappels à J+3, J+10 et J+30 sur les critères de décision.",
  };
  const ecrans = parModule.map((seq, i) => {
    const s = (k: number) => seq[k % seq.length];
    const liste: EcranIA[] = [
      ecran({ sequence: s(0), objectif: 1, mouvement: "accroche", type_activite: "situation_pari", titre: "Le dossier arrive", a_verifier: i === 0 ? ["Délai légal minimal de remise des offres"] : [] }),
      ecran({ sequence: s(0), objectif: 1, mouvement: "premiere_tentative", type_activite: "cas_decisions", titre: "Votre premier avis", evaluation: "formative", reponses: "A. Y aller : le feedback montre le risque de pénalités. B. Ne pas y aller : le feedback explique le manque à gagner. C. Demander un délai : réaliste, mais coûteux." }),
      ecran({ sequence: s(1), objectif: 1, mouvement: "eclairage", type_activite: "apport_explorable", titre: "Ce que regarde un expert", sources: ["Code de la commande publique (à citer précisément)"] }),
      ...objectifs.map((o) => ecran({ sequence: s(o), objectif: o, mouvement: "entrainement_guide", type_activite: i === 0 ? "tri_classement" : "qcm", titre: `Entraînement, objectif ${o}`, evaluation: i === 0 ? "formative" : "finale", reponses: "Chaque choix a un feedback qui explique le raisonnement et sa conséquence." })),
      ecran({ sequence: s(2), objectif: 1, mouvement: "recul_transfert", type_activite: "production_autoevaluation", titre: "Votre grille", reponses: "Grille d’auto-évaluation et exemple d’expert." }),
    ];
    return liste;
  });
  return { scenario, ecrans };
}
