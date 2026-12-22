import type { Memo, PartieSupport } from "@/lib/livrables/schemas";
import type { DiapoSource } from "@/lib/livrables/source";

/**
 * Assistant des apprenants : règles pures (assemblage du cours, validité d'un lien, durées).
 * Le cours est figé à la création du lien : c'est la seule « mémoire » de l'assistant.
 */

/** Taille maximale du cours donné à l'assistant (≈ 100 000 jetons). */
export const CORPUS_MAX = 400_000;
export const DUREES_LIEN_JOURS = [30, 90, 180, 365] as const;
export const QUOTA_DEFAUT = 150;
/** Limites d'une question et d'une conversation côté apprenant. */
export const LIMITES_APPRENANT = { messages: 20, caracteres: 2000 } as const;

const puces = (xs: string[]) => xs.filter((x) => x.trim()).map((x) => `- ${x.trim()}`).join("\n");

/** Support de cours rédigé dans Forge : modules, diapositives, messages clés et notes du formateur. */
export function texteSupportGenere(parties: PartieSupport[]): string {
  return parties
    .map((m, i) => {
      const diapos = m.diapositives.map((d, j) => {
        const lignes = [`### Diapositive ${i + 1}.${j + 1} : ${d.titre}`];
        if (d.intitules_colonnes.length === 2 && d.colonne_droite.length) {
          lignes.push(`${d.intitules_colonnes[0]} :`, puces(d.points), `${d.intitules_colonnes[1]} :`, puces(d.colonne_droite));
        } else if (d.points.length) lignes.push(puces(d.points));
        if (d.a_retenir.trim()) lignes.push(`À retenir : ${d.a_retenir.trim()}`);
        if (d.notes.trim()) lignes.push(`Explications : ${d.notes.trim()}`);
        return lignes.join("\n");
      });
      return [`## Module ${i + 1} : ${m.titre}`, m.objectifs.length ? `Objectifs du module :\n${puces(m.objectifs)}` : "", ...diapos].filter(Boolean).join("\n\n");
    })
    .join("\n\n");
}

/** Fiche mémo remise aux participants. */
export function texteMemo(m: Memo): string {
  return [
    `## Fiche mémo : ${m.titre}`,
    m.accroche,
    ...m.rubriques.map((r) => `### ${r.titre}\n${puces(r.points)}`),
    m.methode.length ? `### Méthode\n${puces(m.methode)}` : "",
    m.pieges.length ? `### Pièges à éviter\n${puces(m.pieges)}` : "",
    m.glossaire.length ? `### Glossaire\n${m.glossaire.map((g) => `- ${g.terme} : ${g.definition}`).join("\n")}` : "",
    m.des_demain.length ? `### Dès demain\n${puces(m.des_demain)}` : "",
  ].filter((x) => x.trim()).join("\n\n");
}

/** Support déposé (PowerPoint, PDF, Word ou texte), page par page. */
export function texteSupportDepose(nom: string, diapos: DiapoSource[]): string {
  const corps = diapos.map((d) => `### Page ${d.numero}\n${d.texte}${d.notes ? `\nExplications : ${d.notes}` : ""}`).join("\n\n");
  return `## Support de cours (${nom})\n\n${corps}`;
}

export type CoursAssistant = {
  titre: string;
  ref: string | null;
  objectifGeneral: string;
  objectifs: string[];
  /** Support de cours (déposé ou rédigé), déjà mis en texte. */
  support: string;
  memo: string;
};

/** Assemble le cours donné à l'assistant, borné à CORPUS_MAX (le support est coupé en dernier recours). */
export function assemblerCorpus(c: CoursAssistant): { corpus: string; tronque: boolean } {
  const tete = [
    `# ${c.ref ? `${c.ref} · ` : ""}${c.titre}`,
    c.objectifGeneral.trim() ? `Objectif général : ${c.objectifGeneral.trim()}` : "",
    c.objectifs.length ? `Objectifs de la formation :\n${puces(c.objectifs)}` : "",
  ].filter(Boolean).join("\n\n");
  const fin = c.memo.trim();
  const place = CORPUS_MAX - tete.length - fin.length - 10;
  const tronque = c.support.length > place;
  const support = tronque ? `${c.support.slice(0, Math.max(0, place))}\n[…]` : c.support;
  return { corpus: [tete, support, fin].filter((x) => x.trim()).join("\n\n"), tronque };
}

/** Un lien sert tant qu'il n'est ni révoqué ni expiré. */
export function lienAssistantValable(l: { expire_le: string; revoque: boolean }, maintenant: number): boolean {
  return !l.revoque && new Date(l.expire_le).getTime() > maintenant;
}
