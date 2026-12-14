import { Fragment, type ReactNode } from "react";
import { LIBELLES_BLOOM, type Deroule, type Quiz, type SortieTexte } from "@/lib/pipeline/schemas";

/**
 * Rendu des sorties du pipeline. Le texte d'analyse est en markdown léger (### titres,
 * listes « - », **gras**) : il est rendu en éléments React, jamais injecté comme HTML.
 */
function enLigne(texte: string): ReactNode[] {
  return texte.split(/(\*\*[^*]+\*\*)/g).map((morceau, i) =>
    morceau.startsWith("**") && morceau.endsWith("**") ? <strong key={i}>{morceau.slice(2, -2)}</strong> : <Fragment key={i}>{morceau}</Fragment>,
  );
}

export function TexteRiche({ texte }: { texte: string }) {
  const blocs: ReactNode[] = [];
  let liste: string[] = [];
  const fermerListe = () => {
    if (liste.length) {
      const items = liste;
      blocs.push(<ul key={`l${blocs.length}`} className="list-disc space-y-1 pl-6">{items.map((t, i) => <li key={i}>{enLigne(t)}</li>)}</ul>);
      liste = [];
    }
  };
  for (const brute of texte.split("\n")) {
    const ligne = brute.trim();
    if (/^[-*•]\s+/.test(ligne)) {
      liste.push(ligne.replace(/^[-*•]\s+/, ""));
      continue;
    }
    fermerListe();
    if (!ligne) continue;
    const titre = ligne.match(/^#{1,4}\s+(.*)$/);
    blocs.push(
      titre ? (
        <h4 key={blocs.length} className="pt-2 font-extrabold text-bleu">{enLigne(titre[1])}</h4>
      ) : (
        <p key={blocs.length}>{enLigne(ligne)}</p>
      ),
    );
  }
  fermerListe();
  return <div className="space-y-2 leading-relaxed">{blocs}</div>;
}

export function VueSortieTexte({ s }: { s: SortieTexte }) {
  return (
    <div className="space-y-4">
      <TexteRiche texte={s.synthese} />
      {s.points_cles.length > 0 && (
        <div className="rounded-xl bg-creme p-4">
          <h4 className="mb-1 font-extrabold text-bleu">Points clés</h4>
          <ul className="list-disc space-y-1 pl-6">{s.points_cles.map((p, i) => <li key={i}>{enLigne(p)}</li>)}</ul>
        </div>
      )}
      {s.points_a_valider.length > 0 && (
        <div className="rounded-xl border-2 border-lilas p-4">
          <h4 className="mb-1 font-extrabold text-prune">À valider par l’équipe</h4>
          <ul className="list-disc space-y-1 pl-6">{s.points_a_valider.map((p, i) => <li key={i}>{enLigne(p)}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

const enLignes = (t: string) => t.split("\n").map((l, i) => <span key={i} className="block">{l}</span>);

export function VueDeroule({ d }: { d: Deroule }) {
  return (
    <div className="space-y-4">
      <p><strong>Objectif stratégique :</strong> {d.objectif_strategique}</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
          <thead className="bg-nuit text-white">
            <tr>
              {["Horaire", "Durée", "Objectif général", "Sous-objectifs", "Méthodes et activités", "Contenus", "Ressources", "Suivi et évaluation"].map((t) => (
                <th key={t} className="px-2 py-2 align-bottom font-bold">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.blocs.map((b, i) => (
              <Fragment key={i}>
                <tr className={b.type === "module" ? "bg-rose/70" : "bg-gris/70"}>
                  <th colSpan={8} className="px-2 py-1.5 font-extrabold">{b.titre}</th>
                </tr>
                {b.lignes.map((l, j) => (
                  <tr key={j} className="border-b border-gris align-top">
                    <td className="whitespace-nowrap px-2 py-2">{l.horaire}</td>
                    <td className="whitespace-nowrap px-2 py-2">{l.duree_heures ? `${String(l.duree_heures).replace(".", ",")} h` : ""}</td>
                    <td className="px-2 py-2">{enLignes(l.objectif_general)}</td>
                    <td className="px-2 py-2">{enLignes(l.sous_objectifs)}</td>
                    <td className="px-2 py-2">{enLignes(l.methodes)}</td>
                    <td className="px-2 py-2">{enLignes(l.contenus)}</td>
                    <td className="px-2 py-2">{enLignes(l.ressources)}</td>
                    <td className="px-2 py-2">{enLignes(l.evaluation)}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const LETTRES = ["A", "B", "C", "D", "E", "F"];

export function VueQuiz({ q, objectifs }: { q: Quiz; objectifs: string[] }) {
  return (
    <div className="space-y-4">
      <p className="italic text-texte">{q.consigne}</p>
      <ol className="space-y-4">
        {q.questions.map((x, i) => (
          <li key={i} className="rounded-xl border border-gris p-4">
            <p className="font-bold">{i + 1}. {x.enonce}</p>
            <ul className="mt-2 space-y-1">
              {x.choix.map((c, k) => (
                <li key={k} className={k === x.bonne_reponse ? "font-semibold text-bleu" : ""}>
                  {LETTRES[k]}. {c} {k === x.bonne_reponse && <span className="text-xs font-bold uppercase">· bonne réponse</span>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-texte">
              {x.objectif === 0 ? "Prérequis" : `Objectif ${x.objectif} : ${objectifs[x.objectif - 1] ?? "?"}`} · {LIBELLES_BLOOM[x.niveau_bloom]}
            </p>
            <p className="mt-1 text-sm">{x.explication}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
