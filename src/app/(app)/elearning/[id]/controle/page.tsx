import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { chargerControle } from "@/lib/elearning/controle";
import { tacheEnCours } from "@/lib/elearning/donnees";
import { LIBELLES_RUBRIQUE, bloquantsQualite, parRubrique, verifierContrastes, type PointQualite } from "@/lib/elearning/qualite";
import { LIBELLES_PILIER, LIBELLES_PRINCIPE, LIBELLES_VERDICT, type Relecture } from "@/lib/elearning/relecture";
import { LIMITE_SUSPEND_12, controlesExport, coursDuModule, tailleMaxSuspend } from "@/lib/elearning/scorm";
import { fichiersMedias } from "@/lib/elearning/medias";
import { identifiantEcran } from "@/lib/elearning/storyboard";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte, Pastille } from "@/components/ui";
import { BoutonAction, Formulaire } from "@/components/elearning/commun";
import { boutonPrincipal, boutonSecondaire, champ } from "@/components/elearning/styles";
import { enregistrerAssistance, lancerRelecture, rouvrirControle, validerControle } from "../../controle-actions";

const date = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" });
const ton = (v: "oui" | "en_partie" | "non") => (v === "oui" ? "bleu" : v === "non" ? "framboise" : "gris");

/** Étape « Contrôle et export » : contrôles bloquants, relecture critique, validation, puis export. */
export default async function PageControle({ params }: PageProps<"/elearning/[id]/controle">) {
  const { id } = await params;
  const { e: base, equipe, supabase } = await elearningCourant(id);

  if (!base.validations.storyboard) {
    return (
      <Carte>
        <p className="text-texte">Le contrôle porte sur le storyboard validé et ses activités. Validez d’abord le storyboard.</p>
        <Link href={`/elearning/${id}/storyboard`} className="mt-3 inline-block text-sm font-semibold text-bleu underline">Aller au storyboard</Link>
      </Carte>
    );
  }

  const d = (await chargerControle(supabase, id))!;
  const { e, cours, controles, ecrans } = d;
  const bloq = bloquantsQualite(controles);
  const valide = e.validations.controle;
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const occupe = tacheEnCours(e.generation, Date.now());
  const lienEcran = (p: PointQualite) => (p.ecran ? `/elearning/${id}/production?ecran=${p.ecran.id}` : null);
  const lienScorm = (n?: number) => `/api/elearning/${id}/scorm${n ? `?module=${n}` : ""}`;
  const contrastes = verifierContrastes();
  const medias = fichiersMedias(cours);
  const minutesMedias = ecrans.reduce((n, x) => n + (x.contenu.duree_media_min || 0), 0);
  const idents = new Map(ecrans.map((x) => [identifiantEcran(x), x.id]));

  return (
    <>
      {/* ---------------------------------------------------------------- bilan */}
      <Carte className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Contrôle qualité</h2>
            <p className="mt-1 text-sm text-texte">
              Contrôles automatiques à chaque affichage : un point <strong>bloquant</strong> empêche la validation, donc l’export.
              Toute modification d’un écran retire la validation : le contrôle est alors à refaire.
            </p>
          </div>
          {valide
            ? <Pastille ton="bleu">Validé par {valide.nom} le {date(valide.le)}</Pastille>
            : <Pastille ton={bloq.length ? "framboise" : "gris"}>{bloq.length ? `${bloq.length} point(s) bloquant(s)` : "Prêt à valider"}</Pastille>}
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Écrans</dt><dd className="text-lg font-extrabold">{ecrans.length}</dd></div>
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Durée calculée</dt><dd className="text-lg font-extrabold">{cours.duree_min} min</dd></div>
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Médias déposés</dt><dd className="text-lg font-extrabold">{medias.length}{minutesMedias ? ` · ${minutesMedias} min` : ""}</dd></div>
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Points à traiter</dt><dd className="text-lg font-extrabold">{bloq.length} bloquant(s) · {controles.length - bloq.length} à savoir</dd></div>
        </dl>
      </Carte>

      {/* ---------------------------------------------------------------- rapport */}
      <Carte className="mb-6">
        <h2 className="text-lg font-extrabold">Rapport des contrôles</h2>
        <div className="mt-3 space-y-4">
          {parRubrique(controles).map(({ rubrique, points }) => (
            <section key={rubrique} aria-labelledby={`rub-${rubrique}`}>
              <h3 id={`rub-${rubrique}`} className="flex items-center gap-2 font-bold">
                {LIBELLES_RUBRIQUE[rubrique]}
                {points.length === 0 ? <Pastille ton="bleu">Conforme</Pastille> : <span className="text-sm font-normal text-texte">({points.length})</span>}
              </h3>
              {points.length > 0 && (
                <ul className="mt-2 space-y-1.5 text-sm">
                  {points.map((p, i) => {
                    const lien = lienEcran(p);
                    return (
                      <li key={`${p.message}-${i}`} className="flex items-start gap-2">
                        <Pastille ton={p.niveau === "bloquant" ? "framboise" : "gris"}>{p.niveau === "bloquant" ? "Bloquant" : "À savoir"}</Pastille>
                        <span>
                          {p.message}
                          {lien && <> <Link href={lien} className="font-semibold text-bleu underline">Ouvrir {p.ecran!.ident}</Link></>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ))}
        </div>
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold text-bleu">Contrastes du lecteur (WCAG 2.1 AA)</summary>
          <table className="mt-2 w-full text-left text-xs">
            <caption className="sr-only">Rapports de contraste des couleurs du lecteur</caption>
            <thead><tr><th scope="col" className="py-1">Usage</th><th scope="col">Rapport</th><th scope="col">Seuil</th><th scope="col">Résultat</th></tr></thead>
            <tbody>
              {contrastes.map((c) => (
                <tr key={c.usage} className="border-t border-gris/60">
                  <td className="py-1">{c.usage}</td><td>{c.rapport.toLocaleString("fr-FR")} : 1</td><td>{c.grand ? "3 : 1" : "4,5 : 1"}</td>
                  <td className={c.ok ? "text-bleu" : "font-bold text-framboise-fonce"}>{c.ok ? "Conforme" : "Insuffisant"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-texte">
            Le lecteur se parcourt entièrement au clavier (focus visible, zones annoncées aux lecteurs d’écran), sans limite de temps,
            avec animations désactivables ; chaque média a ses sous-titres, sa transcription et, pour une vidéo, une alternative textuelle.
          </p>
        </details>
      </Carte>

      {/* ---------------------------------------------------------------- assistance */}
      <Carte className="mb-6">
        <h2 className="text-lg font-extrabold">Assistance de l’apprenant</h2>
        <p className="mt-1 text-sm text-texte">Affichée sur l’écran d’accueil et reprise dans la fiche d’information. Indiquez de vrais contacts : rien n’est inventé.</p>
        {equipe ? (
          <Formulaire action={enregistrerAssistance.bind(null, id)} className="mt-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-sm">
                <span className="mb-0.5 block font-semibold">Assistance technique</span>
                <input name="technique" className={champ} defaultValue={e.assistance.technique ?? ""} placeholder="Service, adresse électronique ou téléphone" maxLength={300} />
              </label>
              <label className="block text-sm">
                <span className="mb-0.5 block font-semibold">Assistance pédagogique</span>
                <input name="pedagogique" className={champ} defaultValue={e.assistance.pedagogique ?? ""} placeholder="Formateur ou équipe pédagogique, contact" maxLength={300} />
              </label>
              <label className="block text-sm">
                <span className="mb-0.5 block font-semibold">Délai de réponse</span>
                <input name="delai" className={champ} defaultValue={e.assistance.delai ?? ""} placeholder="Ex. : sous 48 heures ouvrées" maxLength={120} />
              </label>
            </div>
          </Formulaire>
        ) : (
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <div><dt className="font-semibold">Technique</dt><dd>{e.assistance.technique || "À renseigner"}</dd></div>
            <div><dt className="font-semibold">Pédagogique</dt><dd>{e.assistance.pedagogique || "À renseigner"}</dd></div>
            <div><dt className="font-semibold">Délai</dt><dd>{e.assistance.delai || "À renseigner"}</dd></div>
          </dl>
        )}
      </Carte>

      {/* ---------------------------------------------------------------- relecture */}
      <Carte className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <h2 className="text-lg font-extrabold">Relecture critique par l’IA</h2>
            <p className="mt-1 text-sm text-texte">
              Un appel séparé de celui qui a rédigé les écrans relit le module comme le feraient un professionnel du public, le formateur
              et un concepteur : quatre piliers de l’apprentissage, alignement objectifs / activités / évaluation, signature pédagogique
              ESME. Ses remarques sont des avis : à vous de décider.
            </p>
          </div>
          {equipe && (
            iaConfiguree()
              ? <BoutonAction action={lancerRelecture.bind(null, id)} className={e.relecture ? boutonSecondaire : boutonPrincipal} attente="Lancement…">
                  {occupe ? "Tâche en cours…" : e.relecture ? "Relancer la relecture" : "Lancer la relecture"}
                </BoutonAction>
              : <p className="text-sm text-texte">Clé de l’API Claude non configurée.</p>
          )}
        </div>
        {e.relecture
          ? <AffichageRelecture r={e.relecture} id={id} idents={idents} />
          : <p className="mt-3 text-sm text-texte">Pas encore de relecture.</p>}
      </Carte>

      {/* ---------------------------------------------------------------- validation */}
      <Carte className="mb-6">
        <h2 className="text-lg font-extrabold">Validation</h2>
        {!equipe ? (
          <p className="mt-2 text-sm text-texte">Seuls l’administration et les concepteurs valident le contrôle.</p>
        ) : valide ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-sm">Contrôle validé par <strong>{valide.nom}</strong> le {date(valide.le)}.</p>
            <BoutonAction action={rouvrirControle.bind(null, id)} className={boutonSecondaire} confirmer="Rouvrir le contrôle ? L’export sera fermé jusqu’à la prochaine validation.">Rouvrir</BoutonAction>
          </div>
        ) : bloq.length ? (
          <p className="mt-2 text-sm font-semibold text-framboise-fonce">Validation impossible : {bloq.length} point(s) bloquant(s) à corriger (voir le rapport).</p>
        ) : (
          <div className="mt-2">
            <p className="mb-2 text-sm text-texte">Aucun point bloquant. Relisez les points « à savoir » et la relecture critique, puis validez.</p>
            <BoutonAction action={validerControle.bind(null, id)}>Valider le contrôle</BoutonAction>
          </div>
        )}
      </Carte>

      {/* ---------------------------------------------------------------- export */}
      <Carte>
        <h2 className="text-lg font-extrabold">Export SCORM 1.2</h2>
        <p className="mt-1 text-sm text-texte">
          Un fichier ZIP à déposer tel quel sur la plateforme (Moodle, 360Learning, Rise, SCORM Cloud…) : le manifeste
          <code className="mx-1 rounded bg-gris/40 px-1">imsmanifest.xml</code> est à la racine ; police, logo, lecteur et médias déposés
          sont inclus, sans aucun appel réseau. La plateforme reçoit progression, score, statut, temps passé et résultat de chaque activité
          notée ; jamais les réponses libres. Progression enregistrée au plus : {tailleMaxSuspend(cours)} / {LIMITE_SUSPEND_12} caractères.
        </p>
        {!equipe ? (
          <p className="mt-2 text-sm text-texte">Seuls l’administration et les concepteurs exportent un e-learning.</p>
        ) : !valide ? (
          <p className="mt-2 text-sm font-semibold text-framboise-fonce">Export fermé tant que le contrôle n’est pas validé.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-3">
              <a href={lienScorm()} className={boutonPrincipal} download>Tout le module (SCORM 1.2)</a>
            </div>
            {cours.modules.length > 1 && (
              <>
                <p className="mt-4 text-sm text-texte">Ou un paquet par module (chaque module suivi séparément par la plateforme) :</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {cours.modules.map((m, i) => {
                    const seul = controlesExport(coursDuModule(cours, i + 1)).some((c) => c.niveau === "bloquant");
                    return (
                      <li key={i}>
                        {seul ? <span className="text-sm text-texte">Module {i + 1} : bloqué</span> : <a href={lienScorm(i + 1)} className={`${boutonSecondaire} inline-block text-sm`} download>Module {i + 1} · {m.titre}</a>}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </>
        )}
        <p className="mt-4 text-xs text-texte">
          SCORM 2004 (3e édition), export des questions pour Queoval, capsules d’ancrage, fiche d’information à distance, storyboard Word et
          guide de mise en ligne arrivent avec la prochaine livraison. Le paquet est vérifié automatiquement dans une plateforme simulée ;
          son essai sur SCORM Cloud et sur Moodle reste à faire.
        </p>
      </Carte>
    </>
  );
}

function AffichageRelecture({ r, id, idents }: { r: Relecture; id: string; idents: Map<string, string> }) {
  return (
    <div className="mt-4 space-y-4 text-sm">
      <p className="text-xs text-texte">Relecture du {date(r.le)}, lancée par {r.par}.</p>
      <p className="rounded-xl bg-white p-3 leading-relaxed">{r.synthese}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white p-3">
          <h3 className="font-bold">Test d’intérêt : un professionnel irait-il au bout ?</h3>
          <p className="mt-1"><Pastille ton={ton(r.test_interet.verdict)}>{LIBELLES_VERDICT[r.test_interet.verdict]}</Pastille> {r.test_interet.justification}</p>
        </div>
        <div className="rounded-xl bg-white p-3">
          <h3 className="font-bold">Test de différence : propre à cette formation ?</h3>
          <p className="mt-1"><Pastille ton={ton(r.test_difference.verdict)}>{LIBELLES_VERDICT[r.test_difference.verdict]}</Pastille> {r.test_difference.justification}</p>
        </div>
      </div>
      <div>
        <h3 className="font-bold">Quatre piliers de l’apprentissage</h3>
        <table className="mt-1 w-full text-left text-xs">
          <caption className="sr-only">Note de 1 à 4 par pilier</caption>
          <thead><tr><th scope="col" className="py-1">Pilier</th><th scope="col">Note</th><th scope="col">Constat</th><th scope="col">À améliorer</th></tr></thead>
          <tbody>
            {r.dehaene.map((p) => (
              <tr key={p.pilier} className="border-t border-gris/60 align-top">
                <td className="py-1 font-semibold">{LIBELLES_PILIER[p.pilier]}</td><td>{p.note} / 4</td><td>{p.constat}</td><td>{p.a_ameliorer || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h3 className="font-bold">Alignement objectifs / activités / évaluation</h3>
        <p className="mt-1">{r.alignement.constat}</p>
        {r.alignement.ecarts.length > 0 && <ul className="mt-1 list-disc pl-5">{r.alignement.ecarts.map((x) => <li key={x}>{x}</li>)}</ul>}
      </div>
      <div>
        <h3 className="font-bold">Signature pédagogique ESME</h3>
        <ul className="mt-1 space-y-1">
          {r.signature.map((s) => (
            <li key={s.principe}><Pastille ton={s.respecte ? "bleu" : "framboise"}>{s.respecte ? "Respecté" : "À renforcer"}</Pastille> <strong>{LIBELLES_PRINCIPE[s.principe]}</strong> : {s.constat}</li>
          ))}
        </ul>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><h3 className="font-bold">Point de vue d’un professionnel</h3><p className="mt-1">{r.point_de_vue_metier}</p></div>
        <div><h3 className="font-bold">Point de vue du formateur</h3><p className="mt-1">{r.point_de_vue_formateur}</p></div>
      </div>
      {r.remarques.length > 0 && (
        <div>
          <h3 className="font-bold">Remarques ({r.remarques.length})</h3>
          <ul className="mt-1 space-y-2">
            {r.remarques.map((x, i) => {
              const ecran = x.ecran ? idents.get(x.ecran) : undefined;
              return (
                <li key={i} className="rounded-xl bg-white p-3">
                  <Pastille ton={x.gravite === "majeure" ? "framboise" : "gris"}>{x.gravite === "majeure" ? "Majeure" : "Mineure"}</Pastille>{" "}
                  {x.ecran && (ecran ? <Link href={`/elearning/${id}/production?ecran=${ecran}`} className="font-semibold text-bleu underline">{x.ecran}</Link> : <strong>{x.ecran}</strong>)}
                  {x.ecran ? " · " : ""}{x.remarque}
                  {x.proposition && <p className="mt-1 text-texte"><span className="font-semibold">Proposition :</span> {x.proposition}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
