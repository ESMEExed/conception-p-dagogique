import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { tacheEnCours } from "@/lib/elearning/donnees";
import { ETAPES, LIBELLES_ETAPE, LIBELLES_FORMAT, LIBELLES_STATUT } from "@/lib/elearning/regles";
import { EnTete, Pastille } from "@/components/ui";
import { BoutonAction, SuiviTache } from "@/components/elearning/commun";
import { boutonSecondaire } from "@/components/elearning/styles";
import { appliquerNouveauDeroule } from "../actions";
import { Etapes } from "./etapes";
import { estSimple } from "@/lib/elearning/simple";

export const maxDuration = 300;

/** Étapes dont l'écran existe déjà (les suivantes arrivent avec les prochaines livraisons). */
const PAGES = new Set<string>(["cadrage", "transposition", "storyboard", "production", "controle"]);

/** Toutes les pages d'un module e-learning : en-tête, étapes, tâche en cours, déroulé modifié. */
export default async function LayoutElearning({ children, params }: LayoutProps<"/elearning/[id]">) {
  const { id } = await params;
  const { e, ref, changements, equipe } = await elearningCourant(id);
  const g = e.generation;
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const enCours = tacheEnCours(g, Date.now());
  const simple = estSimple(e);
  const rang = (ETAPES as readonly string[]).indexOf(e.etape === "exporte" ? "controle" : e.etape);

  return (
    <>
      <EnTete
        titre={`E-learning${ref ? ` – ${ref}` : ""}`}
        sousTitre={e.titre}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Pastille ton="prune">{e.format ? LIBELLES_FORMAT[e.format].titre : "Format à choisir"}</Pastille>
            <Pastille ton={e.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUT[e.statut]}</Pastille>
            <Link href={`/programmes/${e.programme_id}`} className="text-sm font-semibold text-bleu underline">Formation d’origine</Link>
          </div>
        }
      />
      {simple ? (
        <Etapes id={id} etapes={[
          { cle: "cadrage", libelle: "Création", disponible: true, validee: Boolean(e.validations.storyboard) },
          { cle: "production", libelle: "Relecture et corrections", disponible: Boolean(e.validations.storyboard), validee: false },
          { cle: "controle", libelle: "Contrôle et export", disponible: Boolean(e.validations.storyboard), validee: Boolean(e.validations.controle) },
        ]} />
      ) : <Etapes id={id} etapes={ETAPES.map((x, i) => ({ cle: x, libelle: LIBELLES_ETAPE[x], disponible: PAGES.has(x) && (i <= Math.max(rang, 1) || (x === "controle" && Boolean(e.validations.storyboard))), validee: Boolean((e.validations as Record<string, unknown>)[x]) }))} />}
      {g && <SuiviTache libelle={g.libelle} enCours={enCours} statut={enCours ? "en_cours" : g.statut} message={g.message} />}
      {!simple && changements.length > 0 && (
        <section aria-labelledby="deroule-change" className="mb-6 rounded-2xl border border-framboise/40 bg-framboise/5 p-4 text-sm">
          <h2 id="deroule-change" className="font-extrabold text-framboise-fonce">Le déroulé de la formation a changé depuis la création de ce module</h2>
          <p className="mt-1 text-texte">Rien n’a été modifié automatiquement. Séquences concernées :</p>
          <ul className="mt-2 list-disc pl-5">
            {changements.map((c) => (
              <li key={`${c.nature}-${c.ordre}-${c.titre}`}>
                {c.nature === "ajoutee" ? "Ajoutée" : c.nature === "supprimee" ? "Supprimée" : "Modifiée"} : S{c.ordre} — {c.titre}
              </li>
            ))}
          </ul>
          {equipe && (
            <div className="mt-3">
              <BoutonAction
                action={appliquerNouveauDeroule.bind(null, id)}
                className={boutonSecondaire}
                confirmer="Reprendre le déroulé actuel de la formation ? Les lignes corrigées à la main sur des séquences inchangées sont conservées ; les validations sont à refaire."
              >
                Mettre à jour à partir du nouveau déroulé
              </BoutonAction>
            </div>
          )}
        </section>
      )}
      {children}
    </>
  );
}
