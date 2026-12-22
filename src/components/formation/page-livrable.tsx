import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { estEquipe } from "@/lib/roles";
import { peutEditer } from "@/lib/edition";
import { iaConfiguree } from "@/lib/ia/client";
import { chargerLivrables, derouleDeReference, interrompue, REDACTION_CLAUDE_AI, type Livrable } from "@/lib/livrables/livrables";
import { RedactionClaudeAi } from "./redaction-claude-ai";
import { planLivrable } from "@/lib/livrables/plan";
import { fichiersDeposes, type RubriqueFichier } from "@/lib/livrables/fichiers";
import type { TypeLivrable } from "@/lib/livrables/schemas";
import { extensionSource, LIBELLES_MODE } from "@/lib/livrables/source";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { BoutonGenerer, SuiviGeneration } from "./generation";
import { DepotFichiers } from "./depot-fichiers";
import { Diaporama } from "./diaporama";
import { Visionneuse } from "@/components/visionneuse";
import { diaposDuSupport } from "@/lib/livrables/diapos-ecran";
import type { PartieSupport } from "@/lib/livrables/schemas";

export type Telechargement = { type: TypeLivrable; libelle: string; detail: string; format: "PowerPoint" | "Word" | "PDF" };

/**
 * Gabarit d'une rubrique générée (support de cours, exercices) : génération par l'IA avec
 * suivi en direct, téléchargements, aperçu du contenu, et fichiers déposés par l'équipe.
 */
export async function PageLivrable({ id, rubrique, titre, presentation, types, libelle, telechargements, apercu, estimation, bas }: {
  id: string;
  rubrique: "support" | "exercices";
  titre: string;
  presentation: string;
  types: TypeLivrable[];
  libelle: string;
  telechargements: (l: Partial<Record<TypeLivrable, Livrable>>) => Telechargement[];
  apercu: (l: Partial<Record<TypeLivrable, Livrable>>) => ReactNode;
  estimation: (plan: ReturnType<typeof planLivrable>) => string;
  /** Bloc ajouté sous l'aperçu (ex. assistant des apprenants). */
  bas?: ReactNode;
}) {
  const profil = await exigerRole();
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) notFound();
  const [livrables, editable, fichiers, ref] = await Promise.all([
    chargerLivrables(supabase, id),
    peutEditer(supabase, id),
    fichiersDeposes(supabase, id, rubrique as RubriqueFichier),
    derouleDeReference(supabase, id),
  ]);
  const equipe = estEquipe(profil.role);
  const miens = types.map((t) => livrables[t]).filter((l): l is Livrable => Boolean(l));
  const enCours = miens.filter((l) => l.statut === "en_redaction");
  // Interrompue depuis longtemps (plus de 3 verrous) : on propose de relancer
  const bloque = interrompue(enCours);
  const echec = miens.find((l) => l.statut === "echec");
  const pret = miens.length === types.length && miens.every((l) => l.statut === "pret");
  const faites = miens.reduce((s, l) => s + l.parties.length, 0);
  const total = miens.reduce((s, l) => s + l.plan.length, 0);
  const plan = ref ? planLivrable(ref.deroule, types[0]) : [];
  // Version finale déposée telle quelle, et supports du formateur utilisables comme base
  const final = fichiers.find((f) => f.final);
  const sources = rubrique === "support" ? fichiers.filter((f) => extensionSource(f.nom)).map((f) => ({ id: f.id, nom: f.nom })) : [];
  const source = miens.find((l) => l.source)?.source;
  const viaClaudeAi = enCours.length > 0 && enCours.every((l) => l.modele === REDACTION_CLAUDE_AI);

  return (
    <>
      <EnTete titre={titre} sousTitre={`${p.ref ? `${p.ref} · ` : ""}${p.fiche.titre}`} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          {final && (
            <Carte className="animate-apparition border-2 border-framboise">
              <div className="flex flex-wrap items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-framboise text-xl text-white" aria-hidden="true">★</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold uppercase tracking-wide text-framboise-fonce">Version finale déposée</p>
                  <p className="break-words text-lg font-extrabold text-nuit">{final.nom}</p>
                  <p className="text-sm text-texte">Déjà au format ESME et complète : c’est le document à remettre pour cette formation.</p>
                </div>
                <a href={`/api/programmes/${id}/fichiers/${final.id}`} className="rounded-xl bg-framboise px-5 py-2.5 font-bold text-white hover:bg-framboise-fonce">Télécharger la version finale</a>
              </div>
            </Carte>
          )}
          <Carte className="relative overflow-hidden">
            <div className="trame pointer-events-none absolute inset-y-0 right-0 w-40 opacity-60" aria-hidden="true" />
            <div className="relative">
              <div className="flex flex-wrap items-center gap-2">
                <Pastille ton="prune">Généré par l’IA</Pastille>
                <Pastille ton="gris">Format ESME</Pastille>
                {pret && <Pastille ton="bleu">Prêt</Pastille>}
                {source && <Pastille ton="framboise">{LIBELLES_MODE[source.mode]} · {source.nom}</Pastille>}
              </div>
              <p className="mt-3 max-w-2xl">{presentation}</p>
              {plan.length > 0 && <p className="mt-2 text-sm font-semibold text-bleu">{estimation(plan)}</p>}

              <div className="mt-5">
                {viaClaudeAi && <div className="mb-5"><SuiviGeneration id={id} faites={faites} total={total} libelle={libelle} viaClaudeAi /></div>}
                {enCours.length > 0 && !bloque && !viaClaudeAi ? (
                  <SuiviGeneration id={id} faites={faites} total={total} libelle={libelle} />
                ) : (
                  <>
                    {echec && (
                      <p role="alert" className="mb-4 rounded-xl border-l-4 border-framboise-fonce bg-rose/20 px-4 py-3 text-sm">
                        <strong>La génération a échoué :</strong> {echec.erreur ?? "erreur inconnue"}. Vous pouvez relancer.
                      </p>
                    )}
                    {bloque && <p role="alert" className="mb-4 rounded-xl bg-sable px-4 py-3 text-sm">La génération s’est interrompue. Relancez-la.</p>}
                    {pret && (livrables.support || livrables.memo) && (
                      <div className="mb-4 flex flex-wrap gap-2">
                        {livrables.support && (
                          <Visionneuse
                            libelle="👁 Voir le diaporama" titre={`Support de cours : ${p.fiche.titre}`}
                            telecharger={`/api/programmes/${id}/livrables/support`}
                            className="bouton-ia inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white"
                          >
                            <Diaporama diapos={diaposDuSupport(p.fiche.titre, p.ref, livrables.support.parties as PartieSupport[])} />
                          </Visionneuse>
                        )}
                        {livrables.memo && (
                          <Visionneuse
                            libelle="👁 Voir la fiche mémo" titre={`Fiche mémo : ${p.fiche.titre}`}
                            src={`/api/programmes/${id}/livrables/memo?format=pdf&apercu=1`} telecharger={`/api/programmes/${id}/livrables/memo?format=pdf`}
                          />
                        )}
                      </div>
                    )}
                    {pret && (
                      <div className="mb-5 grid gap-3 lg:grid-cols-2">
                        {telechargements(livrables).map((t) => (
                          <a
                            key={`${t.type}-${t.format}`}
                            href={`/api/programmes/${id}/livrables/${t.type}${t.format === "PDF" ? "?format=pdf" : ""}`}
                            className="group flex items-center gap-4 rounded-2xl border border-gris bg-white p-4 hover:-translate-y-0.5 hover:border-bleu hover:shadow-lg"
                          >
                            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-sm font-extrabold text-white ${t.format === "PowerPoint" ? "bg-framboise" : t.format === "PDF" ? "bg-nuit" : "bg-bleu"}`} aria-hidden="true">
                              {t.format === "PowerPoint" ? "P" : t.format === "PDF" ? "PDF" : "W"}
                            </span>
                            <span className="min-w-0">
                              <span className="block font-extrabold text-nuit group-hover:text-bleu">{t.libelle}</span>
                              <span className="block text-sm text-texte">{t.detail}</span>
                            </span>
                            <span className="ml-auto text-xl text-bleu transition-transform group-hover:translate-y-0.5" aria-hidden="true">↓</span>
                          </a>
                        ))}
                      </div>
                    )}
                    {equipe ? (
                      <BoutonGenerer
                        id={id}
                        rubrique={rubrique}
                        existe={miens.length > 0}
                        libelle={rubrique === "support" ? "le support de cours" : "les exercices"}
                        desactive={!iaConfiguree() ? "La clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur." : undefined}
                        sources={sources}
                      />
                    ) : (
                      !pret && <p className="text-sm text-texte">L’équipe de conception n’a pas encore généré cette rubrique.</p>
                    )}
                  </>
                )}
              </div>
            </div>
          </Carte>
          {equipe && (
            <RedactionClaudeAi
              reference={p.ref ?? p.fiche.titre}
              rubrique={rubrique}
              sources={sources}
            />
          )}
          {pret && <Carte><h2 className="text-lg font-extrabold text-bleu">Aperçu du contenu</h2><div className="mt-3">{apercu(livrables)}</div></Carte>}
          {bas}
        </div>
        <Carte className="h-fit xl:sticky xl:top-6">
          <DepotFichiers
            id={id}
            rubrique={rubrique}
            fichiers={fichiers}
            peutDeposer={equipe || editable}
            peutSupprimer={equipe}
            titre="Vos propres fichiers"
            aide={rubrique === "support"
              ? "Déposez un cours (PowerPoint, Word, PDF) ou de simples notes (.txt, .md). Vous choisirez ensuite : le mettre au format ESME, le mettre au format et l’étoffer, ou en faire un vrai support. Déjà prêt aux couleurs ESME ? Marquez-le « version finale »."
              : "Déposez vos exercices existants ; un livret déjà prêt peut être marqué « version finale »."}
            peutMarquerFinal={equipe}
          />
        </Carte>
      </div>
    </>
  );
}
