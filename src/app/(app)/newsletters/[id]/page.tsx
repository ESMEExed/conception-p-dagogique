import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { chargerNewsletter, corrige, maReponse, suiviQuiz } from "@/lib/newsletter/newsletter";
import { erreursPublication } from "@/lib/newsletter/regles";
import { Actualisation } from "../actualisation";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { FormulaireEdition, FormulaireQuiz } from "../formulaires";
import { publierNumero, supprimerNumero } from "../actions";

const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default async function PageNewsletter({ params }: PageProps<"/newsletters/[id]">) {
  const { id } = await params;
  const profil = await exigerRole();
  const supabase = await supabaseServeur();
  const n = await chargerNewsletter(supabase, id);
  if (!n) notFound();
  const equipe = estEquipe(profil.role);
  const [moi, suivi] = await Promise.all([
    maReponse(supabase, id, profil.id),
    equipe && n.statut === "publiee" ? suiviQuiz(supabase, id) : Promise.resolve([]),
  ]);
  const corr = equipe || moi ? await corrige(supabase, id) : null;
  const bloquants = erreursPublication(n);
  const statut = n.etat;

  return (
    <>
      <EnTete
        titre={n.titre}
        sousTitre={`Veille du ${jour(n.periode_debut)} au ${jour(n.periode_fin)}`}
        actions={<Link href="/newsletters" className="font-semibold text-bleu underline">Retour aux newsletters</Link>}
      />

      <Actualisation actif={statut === "en_redaction"} />
      {statut === "en_redaction" && (
        <Carte className="mb-6 border-l-8 border-prune">
          <p role="status" className="font-semibold text-bleu">
            Rédaction de la newsletter et du quiz à partir de la veille : comptez une à deux minutes.
            Vous pouvez quitter cette page, le numéro apparaîtra en brouillon dans la liste.
          </p>
        </Carte>
      )}
      {equipe && (statut === "echec" || statut === "interrompue") && (
        <Carte className="mb-6 border-l-8 border-framboise">
          <p role="alert" className="mb-3 font-semibold text-framboise-fonce">
            {statut === "echec" ? `La rédaction a échoué : ${n.erreur ?? "motif inconnu"}` : "La rédaction s’est interrompue (le serveur s’est arrêté avant la fin)."}
          </p>
          <form action={supprimerNumero.bind(null, id)}>
            <button className="rounded-full border-2 border-framboise px-5 py-2 font-bold text-framboise-fonce hover:bg-framboise hover:text-white">Supprimer et revenir à la liste</button>
          </form>
        </Carte>
      )}

      {equipe && n.statut === "brouillon" && (
        <Carte className="mb-6 border-l-8 border-prune">
          <p className="mb-3"><Pastille ton="gris">Brouillon</Pastille> Invisible des formateurs tant qu’il n’est pas publié. Relisez les rubriques et le quiz ci-dessous.</p>
          {bloquants.map((b) => <p key={b} className="font-semibold text-framboise-fonce">{b}</p>)}
          <div className="mt-3 flex flex-wrap gap-3">
            <form action={publierNumero.bind(null, id)}>
              <button disabled={bloquants.length > 0} className="rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60">Publier pour les formateurs</button>
            </form>
            <form action={supprimerNumero.bind(null, id)}>
              <button className="rounded-full border-2 border-framboise px-5 py-2 font-bold text-framboise-fonce hover:bg-framboise hover:text-white">Supprimer le brouillon</button>
            </form>
          </div>
        </Carte>
      )}

      <article className="space-y-6">
        {n.edito && (
          <Carte>
            <h2 className="mb-2 text-xl font-extrabold text-bleu">Édito</h2>
            <p className="whitespace-pre-line">{n.edito}</p>
          </Carte>
        )}
        {n.rubriques.map((r, i) => (
          <Carte key={i}>
            <h2 className="mb-2 text-xl font-extrabold text-bleu">{r.titre}</h2>
            <p className="whitespace-pre-line">{r.texte}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {r.sources.map((s) => (
                <li key={s.url}>Source : <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-bleu underline">{s.titre}</a></li>
              ))}
            </ul>
          </Carte>
        ))}
      </article>

      <section className="mt-8">
        <Carte>
          <h2 className="mb-4 text-xl font-extrabold text-bleu">Quiz ({n.quiz.length} questions)</h2>
          {moi ? (
            <>
              <p className="mb-4 text-lg font-bold" data-testid="score-quiz">Votre score : {moi.score} / {moi.total}</p>
              <Correction quiz={n.quiz} corr={corr} reponses={moi.reponses} />
            </>
          ) : n.statut === "publiee" ? (
            <FormulaireQuiz id={id} quiz={n.quiz} />
          ) : (
            <Correction quiz={n.quiz} corr={corr} />
          )}
        </Carte>
      </section>

      {equipe && n.statut === "publiee" && (
        <section className="mt-8">
          <Carte>
            <h2 className="mb-3 text-xl font-extrabold text-bleu">Suivi du quiz</h2>
            <p className="mb-3 text-sm text-texte">
              {suivi.filter((s) => s.score !== null).length} réponse(s) sur {suivi.length} personne(s).
            </p>
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b-2 border-gris"><th className="py-2">Formateur</th><th>Statut</th><th>Score</th><th>Date</th></tr></thead>
              <tbody>
                {suivi.map((s) => (
                  <tr key={s.profil_id} className="border-b border-gris">
                    <td className="py-2">{s.nom}</td>
                    <td>{s.score === null ? <Pastille ton="framboise">À faire</Pastille> : <Pastille>Fait</Pastille>}</td>
                    <td>{s.score === null ? "—" : `${s.score} / ${s.total}`}</td>
                    <td>{s.date ? jour(s.date) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Carte>
        </section>
      )}

      {equipe && n.statut === "brouillon" && (
        <section className="mt-8">
          <Carte>
            <h2 className="mb-4 text-xl font-extrabold text-bleu">Modifier le brouillon</h2>
            <FormulaireEdition id={id} titre={n.titre} edito={n.edito} rubriques={n.rubriques} />
          </Carte>
        </section>
      )}
    </>
  );
}

function Correction({ quiz, corr, reponses }: { quiz: { question: string; choix: string[] }[]; corr: { bonne: number; explication: string }[] | null; reponses?: number[] }) {
  return (
    <ol className="space-y-4">
      {quiz.map((q, i) => {
        const c = corr?.[i];
        return (
          <li key={i}>
            <p className="font-bold">{i + 1}. {q.question}</p>
            <ul className="mt-1 space-y-0.5 pl-4">
              {q.choix.map((ch, j) => (
                <li key={j} className={c?.bonne === j ? "font-semibold text-bleu" : reponses?.[i] === j ? "text-framboise-fonce line-through" : ""}>
                  {c?.bonne === j ? "✓ " : reponses?.[i] === j ? "✗ " : "• "}{ch}
                </li>
              ))}
            </ul>
            {c?.explication && <p className="mt-1 text-sm text-texte">{c.explication}</p>}
          </li>
        );
      })}
    </ol>
  );
}
