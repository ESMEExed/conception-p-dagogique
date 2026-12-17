import Link from "next/link";
import { elearningCourant } from "@/lib/elearning/acces";
import { chargerCoursLecteur } from "@/lib/elearning/donnees";
import { LIMITE_SUSPEND_12, controlesExport, coursDuModule, tailleMaxSuspend } from "@/lib/elearning/scorm";
import { Carte, Pastille } from "@/components/ui";
import { boutonPrincipal, boutonSecondaire } from "@/components/elearning/styles";

/** Étape 5 : contrôle et export. Paquet SCORM 1.2 du module entier ou d'un module seul. */
export default async function PageControle({ params }: PageProps<"/elearning/[id]/controle">) {
  const { id } = await params;
  const { e, equipe, supabase } = await elearningCourant(id);

  if (!e.validations.storyboard) {
    return (
      <Carte>
        <p className="text-texte">L’export s’appuie sur le storyboard validé et ses activités. Validez d’abord le storyboard.</p>
        <Link href={`/elearning/${id}/storyboard`} className="mt-3 inline-block text-sm font-semibold text-bleu underline">Aller au storyboard</Link>
      </Carte>
    );
  }

  const cours = (await chargerCoursLecteur(supabase, id, { apercu: false }))!;
  const controles = controlesExport(cours);
  const bloq = controles.filter((c) => c.niveau === "bloquant");
  const lien = (n?: number) => `/api/elearning/${id}/scorm${n ? `?module=${n}` : ""}`;

  return (
    <>
      <Carte className="mb-6">
        <h2 className="text-lg font-extrabold">Export SCORM 1.2</h2>
        <p className="mt-1 text-sm text-texte">
          Un fichier ZIP à déposer tel quel sur la plateforme de formation (Moodle, 360Learning, Rise, SCORM Cloud…) : le manifeste
          <code className="mx-1 rounded bg-gris/40 px-1">imsmanifest.xml</code> est à la racine, le module est autonome (police, logo et
          lecteur inclus, aucun appel réseau). La plateforme reçoit la progression, le score, le statut (réussi, échoué ou terminé), le
          temps passé et le résultat de chaque activité notée ; jamais les réponses libres de l’apprenant.
        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Écrans</dt><dd className="text-lg font-extrabold">{cours.modules.reduce((n, m) => n + m.ecrans.length, 0)}</dd></div>
          <div className="rounded-xl bg-white p-3"><dt className="text-texte">Durée calculée</dt><dd className="text-lg font-extrabold">{cours.duree_min} min</dd></div>
          <div className="rounded-xl bg-white p-3">
            <dt className="text-texte">Progression enregistrée (au plus)</dt>
            <dd className="text-lg font-extrabold">{tailleMaxSuspend(cours)} / {LIMITE_SUSPEND_12} caractères</dd>
          </div>
        </dl>
      </Carte>

      <Carte className="mb-6">
        <h2 className="text-lg font-extrabold">Contrôles avant export</h2>
        {controles.length === 0 ? (
          <p className="mt-2 text-sm font-semibold text-bleu">Aucun point à signaler.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm">
            {controles.map((c) => (
              <li key={c.message} className="flex items-start gap-2">
                <Pastille ton={c.niveau === "bloquant" ? "framboise" : "gris"}>{c.niveau === "bloquant" ? "Bloquant" : "À savoir"}</Pastille>
                <span>{c.message}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-texte">Les contrôles qualité complets (relecture critique, accessibilité) arrivent avec une prochaine livraison.</p>
      </Carte>

      <Carte>
        <h2 className="text-lg font-extrabold">Télécharger</h2>
        {!equipe ? (
          <p className="mt-2 text-sm text-texte">Seuls l’administration et les concepteurs exportent un e-learning.</p>
        ) : bloq.length ? (
          <p className="mt-2 text-sm font-semibold text-framboise-fonce">Export impossible tant qu’il reste un point bloquant.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap gap-3">
              <a href={lien()} className={boutonPrincipal} download>Tout le module (SCORM 1.2)</a>
            </div>
            {cours.modules.length > 1 && (
              <>
                <p className="mt-4 text-sm text-texte">Ou un paquet par module (chaque module suivi séparément par la plateforme) :</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {cours.modules.map((m, i) => {
                    const seul = controlesExport(coursDuModule(cours, i + 1)).some((c) => c.niveau === "bloquant");
                    return (
                      <li key={i}>
                        {seul ? <span className="text-sm text-texte">Module {i + 1} : bloqué</span> : <a href={lien(i + 1)} className={`${boutonSecondaire} inline-block text-sm`} download>Module {i + 1} · {m.titre}</a>}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            <p className="mt-4 text-xs text-texte">
              SCORM 2004 (3e édition), export des questions pour Queoval, capsules d’ancrage et fiche d’information à distance arrivent avec les prochaines livraisons.
              Le paquet est vérifié automatiquement dans une plateforme simulée ; son essai sur SCORM Cloud et sur Moodle reste à faire.
            </p>
          </>
        )}
      </Carte>
    </>
  );
}
