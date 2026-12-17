import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { chargerEcransProduits, tacheEnCours } from "@/lib/elearning/donnees";
import { LIBELLES_ACTIVITE, type TypeActivite } from "@/lib/elearning/regles";
import { EVALUATIONS, LIBELLES_EVALUATION, identifiantEcran } from "@/lib/elearning/storyboard";
import { LIBELLES_GENRE, estNotee, genresPour, problemesActivite, resumeActivite } from "@/lib/elearning/activites";
import { apercuValable, comparerTextes } from "@/lib/elearning/editeur";
import { lireActivite } from "@/lib/elearning/lecteur";
import { Carte, Pastille } from "@/components/ui";
import { BoutonAction, Formulaire } from "@/components/elearning/commun";
import { ApercuLecteur } from "@/components/elearning/apercu-lecteur";
import { EditeurActivite } from "@/components/elearning/editeur-activite";
import { DepotMedia } from "@/components/elearning/depot-media";
import { GrapheBranches } from "@/components/elearning/graphe-branches";
import { BoutonPlan, ChangerForme, CreerApercu, Reecrire } from "@/components/elearning/editeur-outils";
import { boutonSecondaire, champ } from "@/components/elearning/styles";
import { lancerProduction } from "../../actions";
import {
  ajouterEcran, commenter, deciderProposition, deplacerEcran, dupliquerEcran, enregistrerReglages, enregistrerVersion,
  resoudreCommentaire, restaurerVersion, revoquerApercu, supprimerCommentaire, supprimerEcran,
} from "../../editeur-actions";

const date = (d: string) => new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });
const petitBouton = "rounded-lg border border-gris bg-white px-2 py-1 text-xs font-bold text-bleu hover:border-bleu disabled:opacity-50";
type Nom = { nom: string } | { nom: string }[] | null;
const nomDe = (p: Nom) => (Array.isArray(p) ? p[0]?.nom : p?.nom) ?? "Ancien compte";

/**
 * Étape « Production » : l'éditeur du module. À gauche le plan (ajouter, déplacer, dupliquer,
 * supprimer un écran), au centre le vrai lecteur (ordinateur / mobile), à droite les réglages
 * et l'activité de l'écran choisi (forme, champs, réécriture IA avant / après, commentaires).
 * En dessous : graphe du scénario, versions, liens d'aperçu protégés.
 */
export default async function PageProduction({ params, searchParams }: PageProps<"/elearning/[id]/production">) {
  const { id } = await params;
  const { ecran: choisi } = await searchParams;
  const { e, editable, equipe, profil, supabase } = await elearningCourant(id);
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const maintenant = Date.now();
  const occupe = tacheEnCours(e.generation, maintenant);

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
  const modifiable = editable && !occupe;
  const sel = ecrans.find((x) => x.id === choisi) ?? ecrans[0];

  const [{ data: commentaires }, { data: propositions }, { data: versions }, { data: apercus }] = await Promise.all([
    supabase.from("elearning_commentaires").select("id, ecran_id, contenu, resolu, created_at, auteur, profils(nom)").eq("elearning_id", id).order("created_at"),
    sel
      ? supabase.from("elearning_propositions").select("id, consigne, avant, apres, created_at").eq("ecran_id", sel.id).eq("statut", "propose").order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("elearning_versions").select("id, numero, motif, created_at, profils(nom)").eq("elearning_id", id).order("numero", { ascending: false }).limit(30),
    equipe
      ? supabase.from("elearning_apercus").select("id, expire_le, revoque, created_at").eq("elearning_id", id).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const ouverts = (ecranId: string) => (commentaires ?? []).filter((c) => c.ecran_id === ecranId && !c.resolu).length;
  const duSel = (commentaires ?? []).filter((c) => sel && c.ecran_id === sel.id);
  const lien = (ecranId: string) => `/elearning/${id}/production?ecran=${ecranId}`;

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
          {modifiable && (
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

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_minmax(360px,430px)]">
        {/* ---------------------------------------------------------------- plan */}
        <nav aria-label="Plan du module" className="space-y-3 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
          {modules.map((m, i) => {
            const n = i + 1;
            const liste = ecrans.filter((x) => x.module === n);
            return (
              <Carte key={n} className="!p-3">
                <div className="flex items-center gap-2">
                  <h3 className="min-w-0 flex-1 text-sm font-extrabold">Module {n} · {m.titre}</h3>
                  {modifiable && (
                    <BoutonAction action={lancerProduction.bind(null, id, { module: n })} className="text-xs font-semibold text-bleu underline">
                      Refaire
                    </BoutonAction>
                  )}
                </div>
                <ol className="mt-2 space-y-1">
                  {liste.map((x) => {
                    const ident = identifiantEcran(x);
                    const actif = sel?.id === x.id;
                    const pbs = x.jeu ? problemesActivite(x.jeu).length : 0;
                    const nbc = ouverts(x.id);
                    return (
                      <li key={x.id} id={ident}>
                        <Link
                          href={lien(x.id)}
                          scroll={false}
                          aria-current={actif ? "page" : undefined}
                          className={`block rounded-lg px-2 py-1.5 text-sm ${actif ? "bg-bleu text-white" : "hover:bg-bleu/10"}`}
                        >
                          <span className={`font-mono text-[11px] font-bold ${actif ? "text-white/80" : "text-texte"}`}>{ident}</span>{" "}
                          <span className="font-semibold">{x.contenu.titre}</span>
                          <span className={`mt-0.5 block text-[11px] ${actif ? "text-white/80" : "text-texte"}`}>
                            {x.jeu ? LIBELLES_GENRE[x.jeu.genre] : "À produire"}
                            {pbs ? ` · ${pbs} problème(s)` : ""}
                            {nbc ? ` · ${nbc} commentaire(s)` : ""}
                          </span>
                        </Link>
                        {actif && modifiable && (
                          <div className="mt-1 flex flex-wrap gap-1 pl-2" role="group" aria-label={`Actions sur ${ident}`}>
                            <BoutonPlan action={deplacerEcran.bind(null, id, x.id, -1)} className={petitBouton} libelle={`Monter ${ident}`}>↑ Monter</BoutonPlan>
                            <BoutonPlan action={deplacerEcran.bind(null, id, x.id, 1)} className={petitBouton} libelle={`Descendre ${ident}`}>↓ Descendre</BoutonPlan>
                            <BoutonPlan action={dupliquerEcran.bind(null, id, x.id)} className={petitBouton}>Dupliquer</BoutonPlan>
                            <BoutonPlan action={supprimerEcran.bind(null, id, x.id)} className={`${petitBouton} !text-framboise-fonce`} confirmer={`Supprimer l’écran ${ident} « ${x.contenu.titre} » ? Une version est enregistrée avant.`}>
                              Supprimer
                            </BoutonPlan>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {modifiable && (
                  <BoutonPlan action={ajouterEcran.bind(null, id, n, sel?.module === n ? sel.id : null)} className="mt-2 text-xs font-bold text-bleu underline">
                    + Ajouter un écran{sel?.module === n ? ` après ${identifiantEcran(sel)}` : ""}
                  </BoutonPlan>
                )}
              </Carte>
            );
          })}
        </nav>

        {/* ---------------------------------------------------------------- aperçu */}
        <div className="xl:sticky xl:top-4 xl:self-start">
          <Carte>
            <h2 className="mb-3 text-lg font-extrabold">Aperçu dans le lecteur{sel ? ` · ${identifiantEcran(sel)}` : ""}</h2>
            <ApercuLecteur key={`${sel?.id}:${JSON.stringify(sel?.activite ?? null).length}:${sel?.contenu.titre}`} id={id} titre={e.titre} ecran={sel?.id} />
            <p className="mt-3 text-xs text-texte">
              Aperçu de travail : les réponses restent dans ce navigateur, rien n’est transmis. Les médias à produire et les écrans sans activité sont signalés.
            </p>
          </Carte>
        </div>

        {/* ---------------------------------------------------------------- écran choisi */}
        {sel && (
          <section aria-label={`Écran ${identifiantEcran(sel)}`} className="space-y-4">
            <Carte>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-texte">{identifiantEcran(sel)}</span>
                {sel.jeu ? <Pastille ton={estNotee(sel.jeu) ? "bleu" : "gris"}>{LIBELLES_GENRE[sel.jeu.genre]}</Pastille> : <Pastille ton="framboise">À produire</Pastille>}
                {sel.activite_modifiee && <Pastille ton="prune">Corrigée à la main</Pastille>}
              </div>
              <h2 className="mt-2 text-lg font-extrabold leading-snug">{sel.contenu.titre}</h2>
              <p className="mt-1 text-xs text-texte">
                Prévu au storyboard : {LIBELLES_ACTIVITE[sel.contenu.type_activite as TypeActivite] ?? sel.contenu.type_activite}
                {sel.jeu ? ` · ${resumeActivite(sel.jeu)}` : ""}
                {sel.jeu && !genresPour(sel.contenu.type_activite).includes(sel.jeu.genre) ? " · forme différente de celle prévue" : ""}
              </p>
              {modifiable ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-bold text-bleu">Réglages de l’écran</summary>
                  <Formulaire key={sel.id + sel.contenu.titre + sel.contenu.evaluation} action={enregistrerReglages.bind(null, id, sel.id)} className="mt-2 space-y-2">
                    <label className="block">
                      <span className="mb-0.5 block text-xs font-semibold text-texte">Titre</span>
                      <input name="titre" className={champ} defaultValue={sel.contenu.titre} required maxLength={300} />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-xs font-semibold text-texte">Évaluation</span>
                      <select name="evaluation" className={champ} defaultValue={sel.contenu.evaluation}>
                        {EVALUATIONS.map((v) => <option key={v} value={v}>{LIBELLES_EVALUATION[v]}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block text-xs font-semibold text-texte">Texte d’introduction affiché</span>
                      <textarea name="contenu" rows={3} className={champ} defaultValue={sel.contenu.contenu} />
                    </label>
                  </Formulaire>
                </details>
              ) : null}
            </Carte>

            <Carte>
              <h3 className="font-extrabold">Activité</h3>
              {sel.jeu && problemesActivite(sel.jeu).length > 0 && (
                <ul className="mt-2 list-disc pl-5 text-sm text-framboise-fonce">
                  {problemesActivite(sel.jeu).map((p) => <li key={p}>{p}</li>)}
                </ul>
              )}
              {modifiable ? (
                <div className="mt-3 space-y-4">
                  <ChangerForme key={`${sel.id}:${sel.jeu?.genre}`} id={id} ecranId={sel.id} actuelle={sel.jeu?.genre ?? null} />
                  {sel.jeu
                    ? <EditeurActivite key={`${sel.id}:${JSON.stringify(sel.jeu)}`} id={id} ecranId={sel.id} activite={sel.jeu} />
                    : <p className="text-sm text-texte">Pas encore d’activité : lancez la production, ou choisissez une forme ci-dessus pour l’écrire à la main.</p>}
                  {sel.jeu?.genre === "media" && <DepotMedia id={id} ecranId={sel.id} fichier={sel.jeu.fichier} />}
                </div>
              ) : (
                <p className="mt-2 text-sm text-texte">{sel.jeu ? resumeActivite(sel.jeu) : "Pas encore d’activité."} Lecture seule.</p>
              )}
            </Carte>

            {modifiable && sel.jeu && (
              <Carte>
                <h3 className="font-extrabold">Réécrire avec l’IA</h3>
                <p className="mt-1 text-xs text-texte">La proposition s’affiche avant / après ; rien ne change sans votre accord.</p>
                <div className="mt-2"><Reecrire id={id} ecranId={sel.id} /></div>
                {(propositions ?? []).map((p) => {
                  const lignes = comparerTextes(p.avant, p.apres).filter((l) => l.change);
                  return (
                    <div key={p.id} className="mt-4 rounded-xl border border-bleu/30 bg-bleu/[0.03] p-3">
                      <p className="text-sm font-bold">Proposition du {date(p.created_at)}{p.consigne ? ` · « ${p.consigne} »` : ""}</p>
                      {lignes.length ? (
                        <table className="mt-2 w-full table-fixed text-xs">
                          <caption className="sr-only">Avant et après la réécriture</caption>
                          <thead><tr className="text-left text-texte"><th className="w-1/4 pb-1">Champ</th><th className="pb-1">Avant</th><th className="pb-1">Après</th></tr></thead>
                          <tbody>
                            {lignes.slice(0, 40).map((l) => (
                              <tr key={l.chemin} className="align-top">
                                <th scope="row" className="py-1 pr-2 text-left font-semibold">{l.chemin}</th>
                                <td className="py-1 pr-2 text-framboise-fonce line-through decoration-framboise/40">{l.avant || "—"}</td>
                                <td className="py-1 font-semibold text-nuit">{l.apres || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : <p className="mt-2 text-sm text-texte">Aucun changement proposé.</p>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <BoutonAction action={deciderProposition.bind(null, id, p.id, true)}>Accepter</BoutonAction>
                        <BoutonAction action={deciderProposition.bind(null, id, p.id, false)} className={boutonSecondaire}>Refuser</BoutonAction>
                      </div>
                    </div>
                  );
                })}
              </Carte>
            )}

            <Carte>
              <h3 className="font-extrabold">Commentaires</h3>
              {duSel.length ? (
                <ul className="mt-2 space-y-2">
                  {duSel.map((c) => (
                    <li key={c.id} className={`rounded-xl border p-2 text-sm ${c.resolu ? "border-gris/60 bg-gris/20 text-texte" : "border-gris bg-white"}`}>
                      <p className="text-xs font-semibold text-texte">{nomDe(c.profils as Nom)} · {date(c.created_at)}{c.resolu ? " · résolu" : ""}</p>
                      <p className="mt-1 whitespace-pre-line">{c.contenu}</p>
                      {(c.auteur === profil.id || equipe) && (
                        <div className="mt-1 flex gap-3">
                          <BoutonAction action={resoudreCommentaire.bind(null, id, c.id, !c.resolu)} className="text-xs font-semibold text-bleu underline">
                            {c.resolu ? "Rouvrir" : "Marquer comme résolu"}
                          </BoutonAction>
                          <BoutonAction action={supprimerCommentaire.bind(null, id, c.id)} className="text-xs font-semibold text-framboise-fonce underline" confirmer="Supprimer ce commentaire ?">
                            Supprimer
                          </BoutonAction>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-1 text-sm text-texte">Aucun commentaire sur cet écran.</p>}
              <Formulaire key={`${sel.id}:${duSel.length}`} action={commenter.bind(null, id, sel.id)} bouton="Commenter" className="mt-3">
                <label className="block">
                  <span className="sr-only">Votre commentaire sur {identifiantEcran(sel)}</span>
                  <textarea name="contenu" rows={2} required maxLength={4000} className={champ} placeholder="Votre remarque sur cet écran…" />
                </label>
              </Formulaire>
            </Carte>
          </section>
        )}
      </div>

      {sel?.jeu?.genre === "branches" && (
        <Carte className="mt-6">
          <h2 className="mb-3 text-lg font-extrabold">Graphe du scénario · {identifiantEcran(sel)}</h2>
          <GrapheBranches activite={sel.jeu} />
        </Carte>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Carte>
          <h2 className="text-lg font-extrabold">Versions</h2>
          <p className="mt-1 text-sm text-texte">
            Une version garde le storyboard et toutes les activités. Elle est aussi enregistrée automatiquement avant une suppression, un changement de forme,
            une réécriture acceptée ou un retour en arrière.
          </p>
          {modifiable && (
            <Formulaire action={enregistrerVersion.bind(null, id)} bouton="Enregistrer une version" className="mt-3">
              <label className="block">
                <span className="mb-0.5 block text-xs font-semibold text-texte">Motif (facultatif)</span>
                <input name="motif" maxLength={300} className={champ} placeholder="Ex. : relu par l’expert métier" />
              </label>
            </Formulaire>
          )}
          {versions?.length ? (
            <ol className="mt-4 space-y-2">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gris bg-white p-2 text-sm">
                  <span className="font-bold">Version {v.numero}</span>
                  <span className="min-w-0 flex-1 text-texte">{v.motif} · {nomDe(v.profils as Nom)} · {date(v.created_at)}</span>
                  {modifiable && (
                    <BoutonAction action={restaurerVersion.bind(null, id, v.id)} className="text-xs font-semibold text-bleu underline" confirmer={`Revenir à la version ${v.numero} ? L’état actuel est enregistré avant.`}>
                      Revenir à cette version
                    </BoutonAction>
                  )}
                </li>
              ))}
            </ol>
          ) : <p className="mt-3 text-sm text-texte">Aucune version pour l’instant.</p>}
        </Carte>

        {equipe && (
          <Carte>
            <h2 className="text-lg font-extrabold">Aperçu protégé</h2>
            <p className="mt-1 text-sm text-texte">
              Un lien à transmettre à un expert ou un client, <strong>sans compte</strong> : le module s’ouvre dans le vrai lecteur, en lecture seule ; rien n’est
              enregistré. Le lien expire à la date choisie et peut être révoqué à tout moment.
            </p>
            <div className="mt-3"><CreerApercu id={id} /></div>
            {apercus?.length ? (
              <ul className="mt-4 space-y-2">
                {apercus.map((a) => {
                  const ok = apercuValable(a, maintenant);
                  return (
                    <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gris bg-white p-2 text-sm">
                      <Pastille ton={ok ? "bleu" : "gris"}>{a.revoque ? "Révoqué" : ok ? "Actif" : "Expiré"}</Pastille>
                      <span className="min-w-0 flex-1 text-texte">Créé le {date(a.created_at)} · expire le {date(a.expire_le)}</span>
                      {ok && (
                        <BoutonAction action={revoquerApercu.bind(null, id, a.id)} className="text-xs font-semibold text-framboise-fonce underline" confirmer="Révoquer ce lien ? Il ne s’ouvrira plus.">
                          Révoquer
                        </BoutonAction>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Carte>
        )}
      </div>
    </>
  );
}
