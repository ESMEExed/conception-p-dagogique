import Link from "next/link";
import type { Elearning } from "@/lib/elearning/donnees";
import { LIBELLES_ORIGINE_SIMPLE, lireReglagesModule } from "@/lib/elearning/simple";
import { Carte } from "@/components/ui";
import { BoutonAction } from "./commun";
import { boutonPrincipal, boutonSecondaire } from "./styles";
import { recreerElearningSimple, reprendreElearningSimple } from "@/app/(app)/elearning/simple-actions";

/**
 * Page d'accueil d'un module créé en mode simple : sa source, l'avancement de la création
 * (plan, écrans, activités) et, une fois prêt, le lien vers la relecture.
 */
export function PanneauSimple({ e, editable, occupe, changements }: { e: Elearning; editable: boolean; occupe: boolean; changements: number }) {
  const r = lireReglagesModule(e.reglages);
  const source = r.source ?? { type: "deroule" as const };
  const chapitres = e.storyboard.modules ?? [];
  const pret = Boolean(e.validations.storyboard) && !occupe && e.generation?.statut !== "echec";
  const echec = !occupe && e.generation?.statut === "echec";

  return (
    <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
      <div className="space-y-6">
        <Carte>
          <h2 className="text-lg font-extrabold">Module créé en mode simple</h2>
          <p className="mt-1 text-sm text-texte">
            {LIBELLES_ORIGINE_SIMPLE[source.type].titre}
            {source.type === "support" ? <> : <strong>{source.nom}</strong></> : null}.
            {" "}{LIBELLES_ORIGINE_SIMPLE[source.type].detail}
          </p>
          <p className="mt-2 text-sm text-texte">
            L’outil écrit 3 à 5 chapitres, chacun au même plan : objectifs, cours (avec un schéma quand il aide), quiz de vérification, « À retenir », puis une évaluation finale.
          </p>
          {occupe && <p className="mt-4 font-semibold text-bleu">Création en cours : vous pouvez quitter la page, une notification vous préviendra.</p>}
          {pret && (
            <div className="mt-4">
              <Link href={`/elearning/${e.id}/production`} className={`${boutonPrincipal} inline-block`}>Relire et corriger le module</Link>
              <p className="mt-2 text-sm text-texte">Ensuite : « Contrôle et export » pour la vérification finale et le paquet SCORM.</p>
            </div>
          )}
          {echec && editable && (
            <div className="mt-4 flex flex-wrap gap-3">
              <BoutonAction action={reprendreElearningSimple.bind(null, e.id)} attente="Reprise…">Reprendre là où elle s’est arrêtée</BoutonAction>
            </div>
          )}
        </Carte>

        {chapitres.length > 0 && (
          <Carte>
            <h2 className="text-lg font-extrabold">Plan du module</h2>
            <ol className="mt-3 space-y-3">
              {chapitres.map((m, i) => (
                <li key={`${i}-${m.titre}`} className="rounded-xl bg-creme/60 p-3">
                  <p className="font-bold text-bleu">Chapitre {i + 1} — {m.titre}</p>
                  <p className="text-sm">{m.objectif_operationnel}</p>
                  <p className="mt-1 text-sm text-texte">{m.intention}</p>
                </li>
              ))}
            </ol>
          </Carte>
        )}
      </div>

      <div className="space-y-6">
        <Carte>
          <h2 className="text-lg font-extrabold">Objectifs repris de la fiche</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {e.objectifs.map((o) => <li key={o}>{o}</li>)}
          </ol>
        </Carte>
        {editable && (
          <Carte>
            <h2 className="text-lg font-extrabold">Tout recréer</h2>
            <p className="mt-1 text-sm text-texte">
              {changements > 0 && source.type === "deroule"
                ? "Le déroulé de la formation a changé depuis la création : recréez le module pour en tenir compte. "
                : ""}
              Le plan, les écrans et les activités sont réécrits depuis la source, y compris ce que vous avez corrigé à la main.
            </p>
            <div className="mt-3">
              <BoutonAction
                action={recreerElearningSimple.bind(null, e.id)}
                className={boutonSecondaire}
                attente="Relance…"
                confirmer="Tout recréer ? Le plan, les écrans et les activités actuels seront remplacés, y compris vos corrections."
              >
                Tout recréer
              </BoutonAction>
            </div>
            <p className="mt-3 text-xs text-texte">
              <Link href={`/programmes/${e.programme_id}/deroule`} className="font-semibold text-bleu underline">Voir le déroulé</Link>
              {" · "}
              <Link href={`/programmes/${e.programme_id}/support`} className="font-semibold text-bleu underline">Voir les supports de cours</Link>
            </p>
          </Carte>
        )}
      </div>
    </div>
  );
}
