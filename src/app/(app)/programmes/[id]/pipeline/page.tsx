import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { estEquipe } from "@/lib/roles";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { VueDeroule, VueQuiz, VueSortieTexte } from "@/components/pipeline-sorties";
import { ETAPE_DEROULE, ETAPE_QUIZ_ACQUIS, ETAPE_QUIZ_POSITIONNEMENT, LIBELLES_STATUT_ETAPE } from "@/lib/pipeline/etapes";
import { chargerPipeline, sortieExportable, type EtatEtape } from "@/lib/pipeline/pipeline";
import type { Deroule, Quiz, SortieTexte } from "@/lib/pipeline/schemas";
import { ActionsEtape, EnchainerEtapes } from "./actions-etape";

export const maxDuration = 300;

const TON_STATUT = { a_faire: "gris", en_cours: "prune", termine: "bleu", obsolete: "framboise", erreur: "framboise" } as const;

function Sortie({ e, objectifs }: { e: EtatEtape; objectifs: string[] }) {
  if (!e.sortie) return null;
  switch (e.type_sortie) {
    case "deroule":
      return <VueDeroule d={e.sortie as Deroule} />;
    case "quiz_positionnement":
    case "quiz_acquis":
      return <VueQuiz q={e.sortie as Quiz} objectifs={objectifs} />;
    default:
      return <VueSortieTexte s={e.sortie as SortieTexte} />;
  }
}

function Etape({ e, numero, ouverte, programmeId, equipe, ia, objectifs }: {
  e: EtatEtape; numero: number; ouverte: boolean; programmeId: string; equipe: boolean; ia: boolean; objectifs: string[];
}) {
  const date = e.termine_le ? new Date(e.termine_le).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : null;
  return (
    <details open={ouverte} id={e.code} className="group rounded-2xl bg-white shadow-sm" data-statut={e.statut}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-5">
        <span className="w-20 text-sm font-bold text-texte" title={e.code}>Étape {numero}</span>
        <span className="flex-1">
          <span className="block text-lg font-extrabold text-nuit">{e.titre}</span>
          <span className="text-sm text-texte">{e.cadre}</span>
        </span>
        {!e.consigne.definitif && <Pastille ton="gris">Consigne brouillon</Pastille>}
        {e.modifie_main && <Pastille ton="prune">Corrigée à la main</Pastille>}
        {e.controles.erreurs.length > 0 && <Pastille ton="framboise">{e.controles.erreurs.length} erreur(s)</Pastille>}
        <Pastille ton={TON_STATUT[e.statut]}>{LIBELLES_STATUT_ETAPE[e.statut]}</Pastille>
      </summary>
      <div className="space-y-4 px-5 pb-5">
        {e.erreur && <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{e.erreur}</p>}
        {e.statut === "obsolete" && (
          <p className="rounded-xl bg-rose/40 p-3">Une étape précédente a changé depuis : relancez cette étape, ou gardez-la telle quelle si le changement ne la concerne pas.</p>
        )}
        {e.consigne_modifiee && <p className="rounded-xl bg-gris/60 p-3 text-sm">La consigne de cette étape a été modifiée depuis sa dernière exécution.</p>}
        {(e.controles.erreurs.length > 0 || e.controles.alertes.length > 0) && (
          <ul className="space-y-1 text-sm">
            {e.controles.erreurs.map((m) => <li key={m} className="font-semibold text-framboise-fonce">✕ {m}</li>)}
            {e.controles.alertes.map((m) => <li key={m} className="text-prune">! {m}</li>)}
          </ul>
        )}
        <Sortie e={e} objectifs={objectifs} />
        {e.sortie != null && (
          <p className="text-xs text-texte">
            {date && <>Exécutée le {date}</>}{e.modele && <> · {e.modele}</>}
            {e.usage.cache_lu ? <> · {e.usage.cache_lu.toLocaleString("fr-FR")} jetons relus depuis le cache</> : null}
            {e.precision && <> · précision : « {e.precision} »</>}
          </p>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-bleu">Consigne de l’étape</summary>
          <p className="mt-2 whitespace-pre-line rounded-xl bg-creme p-3">{e.consigne.texte}</p>
        </details>
        {equipe && (
          <ActionsEtape
            programmeId={programmeId}
            code={e.code}
            titre={e.titre}
            statut={e.statut}
            executable={e.executable}
            iaDisponible={ia}
            precision={e.precision}
            correction={e.type_sortie === "texte" && e.sortie ? (e.sortie as SortieTexte) : null}
          />
        )}
      </div>
    </details>
  );
}

export default async function PagePipeline({ params }: PageProps<"/programmes/[id]/pipeline">) {
  const profil = await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerPipeline(supabase, id);
  if (!p) notFound();

  const { programme, etapes } = p;
  const equipe = estEquipe(profil.role);
  const ia = iaConfiguree();
  const terminees = etapes.filter((e) => e.statut === "termine").length;
  const premiere = etapes.findIndex((e) => e.statut !== "termine");
  const restantes = premiere < 0 ? [] : etapes.slice(premiere).map((e) => e.code);
  const brouillons = etapes.filter((e) => !e.consigne.definitif).length;
  const derouleOk = !("erreur" in sortieExportable(p, ETAPE_DEROULE));
  const quizOk = !("erreur" in sortieExportable(p, ETAPE_QUIZ_POSITIONNEMENT)) && !("erreur" in sortieExportable(p, ETAPE_QUIZ_ACQUIS));
  const objectifs = programme.fiche?.objectifs ?? [];

  return (
    <>
      <EnTete
        titre="Conception guidée en 16 étapes"
        sousTitre={`${programme.ref ? `${programme.ref} · ` : ""}${programme.fiche?.titre ?? ""}`}
        actions={<Link href={`/programmes/${id}/deroule`} className="rounded-xl border-2 border-bleu px-5 py-2 font-bold text-bleu">Retour au déroulé</Link>}
      />
      <Carte className="mb-6 border-l-8 border-lilas">
        <h2 className="font-extrabold text-bleu">À quoi sert cette page ?</h2>
        <p className="mt-1 text-sm">
          C’est l’outil avancé de l’équipe de conception : l’IA construit le <strong>déroulé détaillé et les quiz</strong> en 16 étapes
          successives (analyse du besoin, objectifs, modules, activités…), chacune relisible et corrigeable.
          Vous n’en avez pas besoin pour le travail courant : pour modifier la fiche ou le déroulé, utilisez les onglets
          « Fiche programme » et « Déroulé pédagogique ».
        </p>
      </Carte>
      {!programme.fiche ? (
        <Carte><p>Ce programme n’a pas encore de fiche : le pipeline part de la fiche rédigée.</p></Carte>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="space-y-3">
            {etapes.map((e, i) => (
              <Etape key={e.code} e={e} numero={i + 1} ouverte={i === premiere} programmeId={id} equipe={equipe} ia={ia} objectifs={objectifs} />
            ))}
          </div>
          <aside className="space-y-6">
            <Carte>
              <h2 className="text-lg font-extrabold text-bleu">Avancement</h2>
              <p className="mt-1 text-3xl font-extrabold" data-testid="avancement">{terminees} / {etapes.length}</p>
              <div className="mt-2 h-2 rounded-full bg-gris">
                <div className="h-2 rounded-full bg-bleu" style={{ width: `${(terminees / etapes.length) * 100}%` }} />
              </div>
              {equipe && <div className="mt-4"><EnchainerEtapes programmeId={id} codes={restantes} iaDisponible={ia} /></div>}
              {!ia && <p className="mt-3 text-sm text-texte">Exécution indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur.</p>}
            </Carte>
            <Carte>
              <h2 className="text-lg font-extrabold text-bleu">Exports</h2>
              <div className="mt-3 flex flex-col gap-2">
                {derouleOk ? (
                  <a href={`/api/programmes/${id}/deroule`} className="rounded-xl bg-bleu px-5 py-2 text-center font-bold text-white hover:bg-nuit">Déroulé (Excel)</a>
                ) : (
                  <span className="rounded-xl bg-gris px-5 py-2 text-center font-bold text-texte">Déroulé : étape {etapes.findIndex((x) => x.code === ETAPE_DEROULE) + 1} à terminer</span>
                )}
                {quizOk ? (
                  <a href={`/api/programmes/${id}/quiz`} className="rounded-xl bg-framboise px-5 py-2 text-center font-bold text-nuit hover:bg-rose">Quiz (Excel)</a>
                ) : (
                  <span className="rounded-xl bg-gris px-5 py-2 text-center font-bold text-texte">Quiz : étapes {etapes.findIndex((x) => x.code === ETAPE_QUIZ_POSITIONNEMENT) + 1} et {etapes.findIndex((x) => x.code === ETAPE_QUIZ_ACQUIS) + 1} à terminer</span>
                )}
              </div>
              <p className="mt-3 text-sm text-texte">Une étape qui présente des erreurs de contrôle n’est pas exportée.</p>
            </Carte>
            {brouillons > 0 && (
              <Carte className="border-l-8 border-framboise">
                <h2 className="font-extrabold text-bleu">Consignes provisoires</h2>
                <p className="mt-1 text-sm">
                  {brouillons} étape(s) sur {etapes.length} utilisent encore une consigne provisoire, en attendant les textes définitifs de l’équipe.
                  {profil.role === "admin" && <> <Link href="/reglages/pipeline" className="font-semibold text-bleu underline">Remplacer les consignes</Link></>}
                </p>
              </Carte>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
