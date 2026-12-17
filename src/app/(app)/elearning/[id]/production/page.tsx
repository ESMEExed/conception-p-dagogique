import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { chargerEcransProduits, tacheEnCours } from "@/lib/elearning/donnees";
import { LIBELLES_ACTIVITE, type TypeActivite } from "@/lib/elearning/regles";
import { identifiantEcran } from "@/lib/elearning/storyboard";
import { LIBELLES_GENRE, estNotee, genresPour, problemesActivite, resumeActivite } from "@/lib/elearning/activites";
import { lireActivite } from "@/lib/elearning/lecteur";
import { Carte, Pastille } from "@/components/ui";
import { BoutonAction } from "@/components/elearning/commun";
import { ApercuLecteur } from "@/components/elearning/apercu-lecteur";
import { boutonSecondaire } from "@/components/elearning/styles";
import { lancerProduction } from "../../actions";

/** Étape 4 : production. Les écrans deviennent des activités jouables, vues dans le vrai lecteur. */
export default async function PageProduction({ params }: PageProps<"/elearning/[id]/production">) {
  const { id } = await params;
  const { e, editable, supabase } = await elearningCourant(id);
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const occupe = tacheEnCours(e.generation, Date.now());

  if (!e.validations.storyboard) {
    return (
      <Carte>
        <p className="text-texte">La production s’appuie sur le storyboard validé. Validez-le d’abord.</p>
        <Link href={`/elearning/${id}/storyboard`} className="mt-3 inline-block text-sm font-semibold text-bleu underline">Aller au storyboard</Link>
      </Carte>
    );
  }

  const ecrans = (await chargerEcransProduits(supabase, id)).map((x) => ({ ...x, jeu: lireActivite(x.activite) }));
  const modules = e.storyboard.modules ?? [];
  const produits = ecrans.filter((x) => x.jeu).length;
  const aRevoir = ecrans.filter((x) => x.jeu && problemesActivite(x.jeu).length).length;
  const peutLancer = editable && !occupe;

  return (
    <>
      <Carte className="mb-6">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">Activités jouables</h2>
            <p className="mt-1 text-sm text-texte">
              Chaque écran du storyboard devient une activité : scénario à embranchements, cas à décisions avec dossier, recherche d’erreurs,
              tri ou remise en ordre, QCM ou texte à trous, production avec grille d’auto-évaluation. Une activité corrigée à la main n’est jamais remplacée.
            </p>
            <p className="mt-2 text-sm font-semibold">
              {produits} écran(s) sur {ecrans.length} produits{aRevoir ? ` · ${aRevoir} à revoir` : ""}.
            </p>
          </div>
          {peutLancer && (
            <div className="flex flex-wrap gap-2">
              {produits < ecrans.length && <BoutonAction action={lancerProduction.bind(null, id, {})}>{produits ? "Produire les activités manquantes" : "Produire les activités"}</BoutonAction>}
              {produits > 0 && (
                <BoutonAction action={lancerProduction.bind(null, id, { tout: true })} className={boutonSecondaire} confirmer="Refaire toutes les activités ? Celles corrigées à la main sont gardées.">
                  Tout refaire
                </BoutonAction>
              )}
            </div>
          )}
        </div>
      </Carte>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-4">
          {modules.map((m, i) => {
            const n = i + 1;
            const liste = ecrans.filter((x) => x.module === n);
            return (
              <Carte key={n}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="min-w-0 flex-1 font-extrabold">Module {n} · {m.titre}</h3>
                  {peutLancer && (
                    <BoutonAction action={lancerProduction.bind(null, id, { module: n })} className="text-sm font-semibold text-bleu underline">
                      Refaire ce module
                    </BoutonAction>
                  )}
                </div>
                <ol className="mt-3 space-y-2">
                  {liste.map((x) => {
                    const ident = identifiantEcran(x);
                    const pbs = x.jeu ? problemesActivite(x.jeu) : [];
                    const attendu = genresPour(x.contenu.type_activite);
                    return (
                      <li key={x.id} id={ident} className="rounded-xl border border-gris bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-texte">{ident}</span>
                          <span className="min-w-0 flex-1 font-semibold">{x.contenu.titre}</span>
                          {x.jeu ? <Pastille ton={estNotee(x.jeu.genre) ? "bleu" : "gris"}>{LIBELLES_GENRE[x.jeu.genre]}</Pastille> : <Pastille ton="framboise">À produire</Pastille>}
                          {x.activite_modifiee && <Pastille ton="prune">Corrigée à la main</Pastille>}
                        </div>
                        <p className="mt-1 text-xs text-texte">
                          Prévu au storyboard : {LIBELLES_ACTIVITE[x.contenu.type_activite as TypeActivite] ?? x.contenu.type_activite}
                          {x.jeu ? ` · ${resumeActivite(x.jeu)}` : ""}
                          {x.jeu && !attendu.includes(x.jeu.genre) ? " · forme différente de celle prévue" : ""}
                        </p>
                        {pbs.length > 0 && (
                          <ul className="mt-2 list-disc pl-5 text-sm text-framboise-fonce">
                            {pbs.map((p) => <li key={p}>{p}</li>)}
                          </ul>
                        )}
                        <a href={`/api/elearning/${id}/lecteur?ecran=${x.id}`} target="_blank" rel="noopener" className="mt-2 inline-block text-sm font-semibold text-bleu underline">
                          Voir cet écran dans le lecteur
                        </a>
                      </li>
                    );
                  })}
                </ol>
              </Carte>
            );
          })}
        </div>
        <div className="xl:sticky xl:top-4 xl:self-start">
          <Carte>
            <h2 className="mb-3 text-lg font-extrabold">Aperçu dans le lecteur</h2>
            <ApercuLecteur id={id} titre={e.titre} />
            <p className="mt-3 text-xs text-texte">
              Aperçu de travail : les réponses restent dans ce navigateur, rien n’est transmis. Les médias à produire et les écrans sans activité sont signalés.
            </p>
          </Carte>
        </div>
      </div>
    </>
  );
}
