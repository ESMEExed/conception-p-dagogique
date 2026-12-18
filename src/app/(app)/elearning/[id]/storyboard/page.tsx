import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { chargerEcrans, tacheEnCours } from "@/lib/elearning/donnees";
import { LIBELLES_ACTIVITE, duree, sequencesDuDeroule } from "@/lib/elearning/regles";
import {
  LIBELLES_EVALUATION, LIBELLES_MOUVEMENT, bloquants, controlesStoryboard, couverture, dureeEcran, durees,
  identifiantEcran, sequencesElearning,
} from "@/lib/elearning/storyboard";
import { Carte, Pastille } from "@/components/ui";
import { BoutonAction } from "@/components/elearning/commun";
import { boutonPrincipal, boutonSecondaire } from "@/components/elearning/styles";
import { EditionEcran, EditionModule, LeverPoint } from "@/components/elearning/edition-storyboard";
import { lancerStoryboard, reprendreStoryboard, rouvrirStoryboard, validerStoryboard } from "../../actions";

const date = (iso: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));
const TON_EVALUATION = { aucune: "gris", positionnement: "prune", formative: "bleu", finale: "framboise" } as const;

/** Étape 3 : storyboard. Scénario d'ensemble, écrans par module, couverture des objectifs, contrôles. */
export default async function PageStoryboard({ params }: PageProps<"/elearning/[id]/storyboard">) {
  const { id } = await params;
  const { e, lignes, editable, equipe, changements, supabase, reglages } = await elearningCourant(id);
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const occupe = tacheEnCours(e.generation, Date.now());

  if (!e.validations.transposition) {
    return (
      <Carte>
        <p className="text-texte">Le storyboard s’appuie sur la transposition validée. Validez-la d’abord.</p>
        <Link href={`/elearning/${id}/transposition`} className="mt-3 inline-block text-sm font-semibold text-bleu underline">Aller à la transposition</Link>
      </Carte>
    );
  }

  const sb = e.storyboard ?? {};
  const modules = sb.modules ?? [];
  const ecrans = await chargerEcrans(supabase, id);
  const validee = e.validations.storyboard;
  const modifiable = editable && !validee && !occupe;
  const mpm = reglages.mots_par_minute;
  const d = durees(ecrans, mpm);
  const controles = modules.length ? controlesStoryboard({ objectifs: e.objectifs, bilan: e.bilan.objectifs, lignes, modules, ecrans, motsParMinute: mpm, dureeVisee: e.duree_visee_min }) : [];
  const bloq = bloquants(controles);
  const avert = controles.filter((c) => c.niveau === "avertissement");
  const cov = couverture(e.objectifs, ecrans, e.bilan.objectifs);
  const toutesSequences = sequencesDuDeroule(e.source_deroule).map((s) => s.ordre);
  const changees = new Set(changements.filter((c) => c.nature !== "ajoutee").map((c) => c.ordre));
  const incomplet = modules.length > 0 && (sb.ecrits ?? 0) < modules.length;
  const corriges = ecrans.filter((x) => x.modifie_main).length;
  const synchrones = lignes.filter((l) => l.decision !== "elearning");

  return (
    <>
      {validee && (
        <p className="mb-4 rounded-2xl bg-bleu/10 p-4 text-sm font-semibold text-bleu">
          Storyboard validé par {validee.nom} le {date(validee.le)}. Il n’est plus modifiable sauf si l’équipe le rouvre.
        </p>
      )}

      {!modules.length ? (
        <Carte className="mb-6">
          <p className="text-texte">
            Le storyboard n’a pas encore été rédigé. L’IA écrit d’abord le scénario (fil conducteur, modules de 10 à 20 minutes, plan d’évaluation),
            puis les écrans module par module, pour les {sequencesElearning(lignes).length} séquence(s) décidée(s) en e-learning.
          </p>
          {editable && !occupe && (
            <div className="mt-3"><BoutonAction action={lancerStoryboard.bind(null, id)}>Rédiger le storyboard</BoutonAction></div>
          )}
        </Carte>
      ) : (
        <>
          {incomplet && !occupe && (
            <p role="alert" className="mb-4 rounded-2xl border border-framboise/40 bg-framboise/10 p-4 text-sm font-semibold text-framboise-fonce">
              Rédaction incomplète : {sb.ecrits ?? 0} module(s) sur {modules.length} ont leurs écrans.
              {editable && !validee ? " Reprenez la rédaction : le scénario et les modules déjà écrits sont gardés." : ""}
              {editable && !validee && (
                <span className="mt-3 block">
                  <BoutonAction action={reprendreStoryboard.bind(null, id)}>
                    {`Reprendre la rédaction (modules ${(sb.ecrits ?? 0) + 1} à ${modules.length})`}
                  </BoutonAction>
                </span>
              )}
            </p>
          )}

          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <Carte className="lg:col-span-2">
              <h2 className="text-lg font-extrabold">Fil conducteur : {sb.fil_rouge?.titre}</h2>
              <p className="mt-1 whitespace-pre-line">{sb.fil_rouge?.situation}</p>
              <h3 className="mt-4 font-bold">Plan d’évaluation</h3>
              <ul className="mt-1 list-disc pl-5 text-sm">
                <li><strong>Positionnement :</strong> {sb.evaluation?.positionnement || "aucun"}</li>
                <li><strong>Évaluation finale :</strong> {sb.evaluation?.finale}</li>
              </ul>
              {sb.ancrage && <p className="mt-2 text-sm"><strong>Ancrage après le module :</strong> {sb.ancrage}</p>}
              {synchrones.length > 0 && (
                <p className="mt-2 text-sm text-texte">
                  Hors écrans (temps synchrone, présentiel ou non transposable) : {synchrones.map((l) => `S${l.ordre}`).join(", ")}.
                </p>
              )}
            </Carte>
            <Carte>
              <h2 className="text-lg font-extrabold">Durée calculée</h2>
              <p className="mt-1 text-3xl font-extrabold tabular-nums text-bleu">{duree(d.total)}</p>
              <p className="text-xs text-texte">
                À partir des écrans : lecture à {mpm} mots par minute, temps de chaque activité, médias.
                {e.duree_visee_min ? ` Durée visée : ${duree(e.duree_visee_min)}.` : ""}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {modules.map((m, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <a href={`#module-${i + 1}`} className="truncate text-bleu underline">M{i + 1} · {m.titre}</a>
                    <span className="tabular-nums">{duree(d.parModule.get(i + 1) ?? 0)} <span className="text-texte">/ {duree(m.duree_visee_min)}</span></span>
                  </li>
                ))}
              </ul>
            </Carte>
          </div>

          {(bloq.length > 0 || avert.length > 0) && (
            <section aria-labelledby="controles" className="mb-6 rounded-2xl border border-framboise/40 bg-framboise/5 p-4 text-sm">
              <h2 id="controles" className="font-extrabold text-framboise-fonce">Contrôles</h2>
              {bloq.length > 0 && (
                <>
                  <p className="mt-1 font-semibold">{bloq.length} point(s) bloquant(s) pour la validation :</p>
                  <ul className="mt-1 list-disc pl-5">
                    {bloq.map((c, i) => <li key={i}>{c.ecran ? <a href={`#${c.ecran}`} className="underline">{c.message}</a> : c.message}</li>)}
                  </ul>
                </>
              )}
              {avert.length > 0 && (
                <details className="mt-2" open={bloq.length === 0}>
                  <summary className="cursor-pointer font-semibold">{avert.length} avertissement(s) à relire</summary>
                  <ul className="mt-1 list-disc pl-5">
                    {avert.map((c, i) => <li key={i}>{c.ecran ? <a href={`#${c.ecran}`} className="underline">{c.message}</a> : c.message}</li>)}
                  </ul>
                </details>
              )}
            </section>
          )}

          <Carte className="mb-6 overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <caption className="px-4 pt-4 text-left text-lg font-extrabold">Couverture des objectifs</caption>
              <thead className="bg-creme/70 text-left text-xs uppercase tracking-wider text-texte">
                <tr>
                  <th scope="col" className="w-[40%] px-3 py-3">Objectif de la fiche</th>
                  <th scope="col" className="px-3 py-3">Écrans</th>
                  <th scope="col" className="px-3 py-3 text-center">Positionnement</th>
                  <th scope="col" className="px-3 py-3 text-center">Formative</th>
                  <th scope="col" className="px-3 py-3 text-center">Finale</th>
                </tr>
              </thead>
              <tbody>
                {cov.map((c) => (
                  <tr key={c.numero} className="border-t border-gris/60 align-top">
                    <th scope="row" className="px-3 py-3 text-left font-normal">
                      <strong>{c.numero}.</strong> {c.objectif}
                      {!c.distance && <span className="mt-1 block text-xs font-semibold text-prune">Pas atteignable seul à distance{c.temps_synchrone ? ` : ${c.temps_synchrone}` : ""}</span>}
                      {c.distance && (!c.travaille || !c.evalue) && <span className="mt-1 block text-xs font-bold text-framboise-fonce">{!c.travaille ? "Travaillé par aucun écran" : "Évalué par aucun écran"}</span>}
                    </th>
                    <td className="px-3 py-3 text-xs">{c.ecrans.length ? c.ecrans.join(", ") : "—"}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{c.positionnement || "—"}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{c.formative || "—"}</td>
                    <td className="px-3 py-3 text-center tabular-nums">{c.finale || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Carte>

          {modules.map((m, i) => {
            const n = i + 1;
            const liste = ecrans.filter((x) => x.module === n);
            return (
              <section key={n} id={`module-${n}`} aria-labelledby={`titre-module-${n}`} className="mb-8 scroll-mt-24">
                <div className="mb-3 rounded-2xl bg-gradient-to-r from-bleu to-nuit p-4 text-white shadow-md shadow-bleu/20">
                  <h2 id={`titre-module-${n}`} className="text-xl font-extrabold">Module {n} · {m.titre}</h2>
                  <p className="mt-1 text-sm"><strong>Objectif opérationnel :</strong> {m.objectif_operationnel}</p>
                  <p className="mt-1 text-sm text-white/85">
                    Séquences {m.sequences.map((o) => `S${o}`).join(", ")} · objectifs {m.objectifs.join(", ")} · {duree(d.parModule.get(n) ?? 0)} calculées pour {duree(m.duree_visee_min)} visées
                  </p>
                  {m.rappel_actif && <p className="mt-1 text-sm"><strong>Rappel actif :</strong> {m.rappel_actif}</p>}
                  <p className="mt-1 text-sm"><strong>Production :</strong> {m.production}</p>
                </div>
                {modifiable && <EditionModule id={id} n={n} m={m} />}
                {!liste.length && <p className="text-sm text-texte">Écrans pas encore rédigés.</p>}
                <ol className="mt-3 space-y-3">
                  {liste.map((x) => {
                    const ident = identifiantEcran(x);
                    const c = x.contenu;
                    return (
                      <li key={x.id} id={ident} className="scroll-mt-24">
                        <article aria-labelledby={`${ident}-titre`} className="verre rounded-2xl p-4">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="rounded-md bg-nuit px-2 py-0.5 font-extrabold text-white">{ident}</span>
                            <Pastille ton="gris">{LIBELLES_MOUVEMENT[c.mouvement] ?? c.mouvement}</Pastille>
                            <Pastille>{LIBELLES_ACTIVITE[c.type_activite] ?? c.type_activite}</Pastille>
                            {c.evaluation !== "aucune" && <Pastille ton={TON_EVALUATION[c.evaluation]}>{LIBELLES_EVALUATION[c.evaluation]}</Pastille>}
                            <span className="font-semibold text-texte">S{c.sequence} · objectif {c.objectif} · {duree(dureeEcran(c, mpm))}</span>
                            {x.modifie_main && <span className="font-semibold text-prune">Corrigé à la main</span>}
                            {changees.has(c.sequence) && <span className="font-bold text-framboise-fonce">Séquence modifiée dans le déroulé</span>}
                          </div>
                          <h3 id={`${ident}-titre`} className="mt-2 text-lg font-extrabold">{c.titre}</h3>
                          <p className="text-sm text-texte"><em>{c.intention}</em></p>
                          <p className="mt-2 whitespace-pre-line">{c.contenu}</p>
                          {c.reponses && (
                            <div className="mt-2 rounded-xl bg-creme/60 p-3 text-sm">
                              <p className="text-xs font-bold uppercase tracking-wider text-bleu">Réponses et feedbacks</p>
                              <p className="mt-1 whitespace-pre-line">{c.reponses}</p>
                            </div>
                          )}
                          <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm md:grid-cols-[auto_1fr]">
                            {c.medias && (<><dt className="font-semibold">Média</dt><dd>{c.medias}{c.duree_media_min ? ` (${duree(c.duree_media_min)}, à produire)` : ""}</dd></>)}
                            {c.branchements && (<><dt className="font-semibold">Branchements</dt><dd className="whitespace-pre-line">{c.branchements}</dd></>)}
                            {c.sources.length > 0 && (<><dt className="font-semibold">Sources</dt><dd>{c.sources.join(" · ")}</dd></>)}
                          </dl>
                          {x.a_verifier.length > 0 && (
                            <ul className="mt-2 space-y-1 text-sm" aria-label={`Points à vérifier pour ${ident}`}>
                              {x.a_verifier.map((p, k) => (
                                <li key={k} className={p.leve_le ? "text-texte line-through decoration-texte/40" : "font-semibold text-framboise-fonce"}>
                                  À vérifier : {p.texte}
                                  {p.leve_le ? <span className="ml-2 text-xs no-underline">(vérifié par {p.leve_par} le {date(p.leve_le)})</span> : editable && <span className="ml-2"><LeverPoint id={id} ecranId={x.id} index={k} /></span>}
                                </li>
                              ))}
                            </ul>
                          )}
                          {modifiable && <EditionEcran id={id} ecranId={x.id} identifiant={ident} c={c} sequences={toutesSequences} nbObjectifs={e.objectifs.length} />}
                        </article>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {equipe && !validee && modules.length > 0 && !incomplet && (
          <BoutonAction action={validerStoryboard.bind(null, id)} className={boutonPrincipal} confirmer="Valider le storyboard ? Il servira de base à la production des écrans.">
            Valider le storyboard
          </BoutonAction>
        )}
        {editable && !validee && modules.length > 0 && !occupe && (
          <BoutonAction
            action={lancerStoryboard.bind(null, id)}
            className={boutonSecondaire}
            confirmer={`Relancer toute la rédaction du storyboard ? Le scénario et les ${ecrans.length} écrans actuels seront remplacés${corriges ? `, y compris ${corriges} écran(s) corrigé(s) à la main` : ""}.`}
          >
            Relancer la rédaction
          </BoutonAction>
        )}
        {equipe && validee && (
          <BoutonAction action={rouvrirStoryboard.bind(null, id)} className={boutonSecondaire} confirmer="Rouvrir le storyboard ? Les validations suivantes seront à refaire.">
            Rouvrir le storyboard
          </BoutonAction>
        )}
        {!equipe && modules.length > 0 && <p className="text-sm text-texte">La validation est faite par l’administration ou un concepteur.</p>}
      </div>
    </>
  );
}
