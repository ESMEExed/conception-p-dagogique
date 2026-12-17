import { Fragment } from "react";
import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { tacheEnCours } from "@/lib/elearning/donnees";
import {
  LIBELLES_ACTIVITE, LIBELLES_DECISION, duree, objectifsEnAlerte, sequencesDuDeroule, totaux,
  type TypeActivite,
} from "@/lib/elearning/regles";
import { LIBELLES_BLOOM, type NiveauBloom } from "@/lib/pipeline/schemas";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte, Pastille } from "@/components/ui";
import { BoutonAction } from "@/components/elearning/commun";
import { boutonPrincipal, boutonSecondaire } from "@/components/elearning/styles";
import { EditionLigne } from "@/components/elearning/ligne-transposition";
import { lancerTransposition, rouvrirTransposition, validerTransposition } from "../../actions";

const TONS = { elearning: "bleu", synchrone: "prune", presentiel: "gris", non_transposable: "framboise" } as const;
const date = (iso: string) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

/** Étape 2 : transposition. Un tableau modifiable, une ligne par séquence du déroulé. */
export default async function PageTransposition({ params }: PageProps<"/elearning/[id]/transposition">) {
  const { id } = await params;
  const { e, lignes, editable, equipe, changements } = await elearningCourant(id);
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const occupe = tacheEnCours(e.generation, Date.now());
  const sequences = sequencesDuDeroule(e.source_deroule);
  const t = totaux(lignes, e.duree_visee_min);
  const validee = e.validations.transposition;
  const manquantes = sequences.filter((s) => !lignes.some((l) => l.ordre === s.ordre));
  const alertesObjectifs = objectifsEnAlerte(e.bilan.objectifs ?? []);
  const changees = new Set(changements.filter((c) => c.nature !== "ajoutee").map((c) => c.ordre));
  const modifiable = editable && !validee;

  if (!lignes.length) {
    return (
      <Carte>
        <p className="text-texte">La transposition n’a pas encore été faite.</p>
        {occupe ? null : editable && (
          <div className="mt-3">
            <BoutonAction action={lancerTransposition.bind(null, id)}>Lancer la transposition</BoutonAction>
          </div>
        )}
        <Link href={`/elearning/${id}`} className="mt-3 inline-block text-sm font-semibold text-bleu underline">Revenir au cadrage</Link>
      </Carte>
    );
  }

  return (
    <>
      {validee && (
        <p className="mb-4 rounded-2xl bg-bleu/10 p-4 text-sm font-semibold text-bleu">
          Transposition validée par {validee.nom} le {date(validee.le)}. Elle n’est plus modifiable sauf si l’équipe la rouvre.
        </p>
      )}

      {e.bilan.synthese && (
        <Carte className="mb-6">
          <h2 className="text-lg font-extrabold">Synthèse</h2>
          <p className="mt-1">{e.bilan.synthese}</p>
        </Carte>
      )}

      {alertesObjectifs.length > 0 && (
        <section aria-labelledby="alertes-objectifs" className="mb-6 rounded-2xl border border-framboise/40 bg-framboise/5 p-4">
          <h2 id="alertes-objectifs" className="font-extrabold text-framboise-fonce">Objectifs que l’e-learning seul ne permet pas d’atteindre</h2>
          <p className="mt-1 text-sm text-texte">Ils ne sont ni reformulés ni supprimés : un temps synchrone est proposé.</p>
          <ul className="mt-2 space-y-2 text-sm">
            {alertesObjectifs.map((o) => (
              <li key={o.numero}>
                <strong>Objectif {o.numero} : {e.objectifs[o.numero - 1] ?? "?"}</strong>
                <span className="block text-texte">{o.commentaire}</span>
                {o.temps_synchrone && <span className="block">Temps synchrone proposé : {o.temps_synchrone}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {manquantes.length > 0 && (
        <p role="alert" className="mb-4 rounded-2xl border border-framboise/40 bg-framboise/10 p-4 text-sm font-semibold text-framboise-fonce">
          {manquantes.length} séquence(s) du déroulé à transposer : {manquantes.map((s) => `S${s.ordre}`).join(", ")}. Relancez la transposition (les lignes corrigées à la main sont gardées).
        </p>
      )}

      <Carte className="overflow-x-auto p-0">
        <table className="w-full min-w-[960px] text-sm">
          <caption className="sr-only">Transposition du déroulé en e-learning, séquence par séquence</caption>
          <thead className="bg-creme/70 text-left text-xs uppercase tracking-wider text-texte">
            <tr>
              <th scope="col" className="w-[26%] px-3 py-3">Séquence d’origine</th>
              <th scope="col" className="px-3 py-3">Décision</th>
              <th scope="col" className="w-[34%] px-3 py-3">Activité proposée et justification</th>
              <th scope="col" className="px-3 py-3 text-right">Présentiel</th>
              <th scope="col" className="px-3 py-3 text-right">E-learning</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <Fragment key={l.id}>
              <tr id={`S${l.ordre}`} className="border-t border-gris/60 align-top">
                <td className="px-3 py-3">
                  <span className="text-xs font-bold text-texte">S{l.ordre} · {l.bloc_titre}</span>
                  <p className="font-semibold">{l.objectif}</p>
                  {l.bloom && <span className="text-xs text-texte">Bloom : {LIBELLES_BLOOM[l.bloom as NiveauBloom] ?? l.bloom}</span>}
                  <p className="mt-1 text-xs text-texte">{l.sequence.methodes}</p>
                  {changees.has(l.ordre) && <p className="mt-1 text-xs font-bold text-framboise-fonce">Séquence modifiée dans le déroulé de la formation</p>}
                </td>
                <td className="px-3 py-3">
                  <Pastille ton={TONS[l.decision]}>{LIBELLES_DECISION[l.decision]}</Pastille>
                  {l.modifie_main && <span className="mt-1 block text-xs font-semibold text-prune">Corrigée à la main</span>}
                </td>
                <td className="px-3 py-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-bleu">{LIBELLES_ACTIVITE[l.type_activite as TypeActivite] ?? l.type_activite}</p>
                  <p>{l.activite}</p>
                  <p className="mt-1 text-texte"><em>{l.justification}</em></p>
                  {l.alerte && <p className="mt-1 font-semibold text-framboise-fonce">⚠ {l.alerte}</p>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{duree(l.duree_presentiel_min)}</td>
                <td className="px-3 py-3 text-right font-semibold tabular-nums">{l.decision === "elearning" ? duree(l.duree_elearning_min) : "—"}</td>
              </tr>
              {modifiable && (
                <tr className="align-top">
                  <td colSpan={5} className="px-3 pb-3">
                    <EditionLigne id={id} ligne={l as typeof l & { id: string }} ia={iaConfiguree()} />
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-nuit bg-creme/60 font-bold">
            <tr>
              <th scope="row" colSpan={3} className="px-3 py-3 text-left">
                Total ({lignes.length} séquences, pauses non comptées)
                <span className="block text-xs font-normal text-texte">
                  Gardé en temps synchrone : {duree(t.synchrone_min)} · en présentiel ou sur site : {duree(t.presentiel_garde_min)}
                </span>
              </th>
              <td className="px-3 py-3 text-right tabular-nums">{duree(t.presentiel_min)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{duree(t.elearning_min)}</td>
            </tr>
          </tfoot>
        </table>
      </Carte>
      <p className="mt-2 text-xs text-texte">
        Durées e-learning estimées à ce stade ; elles seront recalculées à partir des écrans (lecture à {""}
        la vitesse réglée, activités, réflexion). Une journée de présentiel ne devient jamais une journée d’e-learning.
      </p>
      {t.ecart && <p className="mt-2 text-sm font-semibold text-framboise-fonce">{t.ecart.message}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {equipe && !validee && (
          <BoutonAction action={validerTransposition.bind(null, id)} className={boutonPrincipal} confirmer="Valider la transposition ? Elle servira de base au storyboard.">
            Valider la transposition
          </BoutonAction>
        )}
        {equipe && validee && (
          <BoutonAction action={rouvrirTransposition.bind(null, id)} className={boutonSecondaire} confirmer="Rouvrir la transposition ? Les validations suivantes seront à refaire.">
            Rouvrir la transposition
          </BoutonAction>
        )}
        {!equipe && <p className="text-sm text-texte">La validation est faite par l’administration ou un concepteur.</p>}
      </div>
    </>
  );
}
