import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { tacheEnCours } from "@/lib/elearning/donnees";
import { BENCHMARK_MIN } from "@/lib/elearning/benchmark";
import { FORMATS, LIBELLES_FORMAT, duree, sequencesDuDeroule } from "@/lib/elearning/regles";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte } from "@/components/ui";
import { BoutonAction, Formulaire } from "@/components/elearning/commun";
import { boutonSecondaire, champ } from "@/components/elearning/styles";
import { PanneauSimple } from "@/components/elearning/panneau-simple";
import { estSimple } from "@/lib/elearning/simple";
import { ajouterConcurrent, enregistrerCadrage, lancerBenchmark, lancerRecommandation, lancerTransposition, retirerConcurrent, supprimerElearning } from "../actions";

/** Étape 1 : cadrage. Fiche et objectifs repris mot pour mot, format, public, benchmark. */
export default async function PageCadrage({ params }: PageProps<"/elearning/[id]">) {
  const { id } = await params;
  const { e, editable, equipe, lignes, changements } = await elearningCourant(id);
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const occupe = tacheEnCours(e.generation, Date.now());
  if (estSimple(e)) return <PanneauSimple e={e} editable={editable} occupe={occupe} changements={changements.length} />;
  const ia = iaConfiguree();
  const sequences = sequencesDuDeroule(e.source_deroule);
  const presentiel = sequences.reduce((n, s) => n + s.duree_presentiel_min, 0);
  const desactive = !editable || occupe || !ia;

  return (
    <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
      <div className="space-y-6">
        <Carte>
          <h2 className="text-lg font-extrabold">Ce que l’e-learning reprend de la formation</h2>
          <p className="mt-1 text-sm text-texte">
            Copiés mot pour mot à la création. La fiche et le déroulé d’origine ne sont jamais modifiés par ce module.
          </p>
          <h3 className="mt-4 text-sm font-bold uppercase tracking-wider text-texte">Intitulé</h3>
          <p className="font-semibold">{e.titre}</p>
          <h3 className="mt-4 text-sm font-bold uppercase tracking-wider text-texte">Objectifs pédagogiques</h3>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {e.objectifs.map((o) => <li key={o}>{o}</li>)}
          </ol>
          <p className="mt-4 text-sm text-texte">
            Déroulé source : {e.source_origine === "modifie" ? "modifié par l’équipe" : "rédigé par la conception guidée"} ·
            {" "}{sequences.length} séquences · {duree(presentiel)} de présentiel hors pauses.{" "}
            <Link href={`/programmes/${e.programme_id}/deroule`} className="font-semibold text-bleu underline">Voir le déroulé</Link>
          </p>
        </Carte>

        <Carte>
          <h2 className="text-lg font-extrabold">Cadrage</h2>
          <Formulaire action={enregistrerCadrage.bind(null, id)} className="mt-3 space-y-4">
            <fieldset disabled={!editable}>
              <legend className="font-bold text-nuit">Format</legend>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                {FORMATS.map((f) => (
                  <label key={f} className="flex cursor-pointer flex-col rounded-xl border-2 border-gris bg-white p-3 has-[:checked]:border-bleu has-[:checked]:bg-bleu/5">
                    <span className="flex items-center gap-2 font-bold">
                      <input type="radio" name="format" value={f} defaultChecked={e.format === f} className="accent-bleu" />
                      {LIBELLES_FORMAT[f].titre}
                      {e.recommandation?.format === f && <span className="rounded-full bg-framboise px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">Recommandé</span>}
                    </span>
                    <span className="mt-1 text-xs text-texte">{LIBELLES_FORMAT[f].detail}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-semibold">Durée visée de l’e-learning (minutes)
                <input name="duree_visee_min" type="number" min={5} max={6000} step={5} defaultValue={e.duree_visee_min ?? ""} disabled={!editable} className={`${champ} mt-1`} placeholder="ex. 90" />
                <span className="mt-1 block text-xs font-normal text-texte">La durée réelle est calculée à partir du contenu : rien n’est ajouté pour l’atteindre.</span>
              </label>
              <label className="block text-sm font-semibold">Équipement des apprenants
                <input name="equipement" defaultValue={e.equipement} disabled={!editable} className={`${champ} mt-1`} placeholder="ex. ordinateur portable, double écran, accès à l’outil métier" />
              </label>
            </div>
            <label className="block text-sm font-semibold">Public précis
              <textarea name="public_cible" rows={2} defaultValue={e.public_cible} disabled={!editable} className={`${champ} mt-1`} />
            </label>
            <label className="block text-sm font-semibold">Contexte métier
              <textarea name="contexte_metier" rows={3} defaultValue={e.contexte_metier} disabled={!editable} className={`${champ} mt-1`} placeholder="Situations de travail, contraintes, documents utilisés, interlocuteurs…" />
            </label>
          </Formulaire>
        </Carte>
      </div>

      <div className="space-y-6">
        <Carte>
          <h2 className="text-lg font-extrabold">Format recommandé</h2>
          {e.recommandation ? (
            <>
              <p className="mt-2 font-bold text-bleu">{LIBELLES_FORMAT[e.recommandation.format].titre}</p>
              <ul className="mt-2 space-y-1 text-sm">
                {e.recommandation.raisons.map((r) => <li key={r} className="flex gap-2"><span className="font-extrabold text-framboise">›</span>{r}</li>)}
              </ul>
              <p className="mt-2 text-xs text-texte">C’est vous qui choisissez le format, dans le cadrage.</p>
            </>
          ) : (
            <p className="mt-2 text-sm text-texte">L’IA lit le déroulé et recommande un format, en trois lignes.</p>
          )}
          {editable && (
            <div className="mt-3">
              <BoutonAction action={lancerRecommandation.bind(null, id)} className={boutonSecondaire}>
                {e.recommandation ? "Redemander une recommandation" : "Recommander un format"}
              </BoutonAction>
            </div>
          )}
        </Carte>

        <Carte>
          <h2 className="text-lg font-extrabold">Benchmark</h2>
          <p className="mt-1 text-sm text-texte">
            Au moins {BENCHMARK_MIN} formations concurrentes sur le même sujet, avec leur lien. Seul ce qui sert un objectif est retenu.
            Les liens trouvés par l’IA viennent de pages réellement consultées.
          </p>
          {e.benchmark.length > 0 && (
            <ul className="mt-3 space-y-3">
              {e.benchmark.map((f, i) => (
                <li key={`${f.lien}-${i}`} className="rounded-xl bg-white/80 p-3 text-sm ring-1 ring-gris">
                  <a href={f.lien} target="_blank" rel="noopener noreferrer" className="font-bold text-bleu underline">{f.nom}</a>
                  <span className="text-texte">{f.organisme ? ` · ${f.organisme}` : ""}{f.format ? ` · ${f.format}` : ""}</span>
                  {f.a_retenir && <p className="mt-1">{f.a_retenir}</p>}
                  {editable && (
                    <div className="mt-1">
                      <BoutonAction action={retirerConcurrent.bind(null, id, i)} className="text-xs font-semibold text-framboise-fonce underline">Retirer</BoutonAction>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {e.benchmark.length < BENCHMARK_MIN && (
            <p className="mt-3 text-sm font-semibold text-framboise-fonce">{e.benchmark.length} formation(s) sur {BENCHMARK_MIN} attendues.</p>
          )}
          {editable && (
            <>
              <div className="mt-3">
                <BoutonAction action={lancerBenchmark.bind(null, id)} className={boutonSecondaire}>Chercher sur le web</BoutonAction>
              </div>
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-bleu">Ajouter une formation à la main</summary>
                <Formulaire action={ajouterConcurrent.bind(null, id)} bouton="Ajouter" className="mt-2 space-y-2">
                  <input name="nom" required placeholder="Nom de la formation" aria-label="Nom de la formation" className={champ} />
                  <input name="organisme" placeholder="Organisme" aria-label="Organisme" className={champ} />
                  <input name="lien" required type="url" placeholder="https://…" aria-label="Lien" className={champ} />
                  <input name="format" placeholder="Modalité et durée" aria-label="Modalité et durée" className={champ} />
                  <textarea name="a_retenir" rows={2} placeholder="Ce qu’on en retient pour notre module" aria-label="Ce qu’on en retient" className={champ} />
                </Formulaire>
              </details>
            </>
          )}
        </Carte>

        <Carte className="bg-gradient-to-br from-bleu to-nuit text-white">
          <h2 className="text-lg font-extrabold">Étape suivante : la transposition</h2>
          <p className="mt-1 text-sm text-white/85">
            L’IA décide, séquence par séquence, de ce qui passe en e-learning et comment. Vous relisez, corrigez chaque ligne, puis validez.
          </p>
          {!ia && <p className="mt-2 text-sm font-semibold">La clé de l’API Claude n’est pas configurée sur ce serveur.</p>}
          {!e.format && <p className="mt-2 text-sm font-semibold">Choisissez d’abord un format (ou la transposition partira d’un format mixte).</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {editable && !e.validations.transposition && (
              <BoutonAction
                action={lancerTransposition.bind(null, id)}
                className="rounded-xl bg-white px-5 py-2.5 font-bold text-bleu hover:bg-creme disabled:opacity-60"
                confirmer={lignes.some((l) => !l.modifie_main) ? "Refaire la transposition ? Les lignes corrigées à la main sont conservées, les autres sont remplacées." : undefined}
              >
                {lignes.length ? "Refaire la transposition" : "Lancer la transposition"}
              </BoutonAction>
            )}
            {lignes.length > 0 && <Link href={`/elearning/${id}/transposition`} className="font-bold underline">Voir la transposition</Link>}
          </div>
          {desactive && editable && occupe && <p className="mt-2 text-xs text-white/80">Une tâche est en cours.</p>}
        </Carte>

        {equipe && (
          <p className="text-right">
            <BoutonAction action={supprimerElearning.bind(null, id)} className="text-sm font-semibold text-framboise-fonce underline" confirmer="Supprimer ce module e-learning ? La formation d’origine n’est pas touchée.">
              Supprimer ce module e-learning
            </BoutonAction>
          </p>
        )}
      </div>
    </div>
  );
}
