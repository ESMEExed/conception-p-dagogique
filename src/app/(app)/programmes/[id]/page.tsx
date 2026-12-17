import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { FicheProgramme } from "@/components/fiche-programme";
import { controler } from "@/lib/fiche/regles";
import { estEquipe } from "@/lib/roles";
import { peutEditer } from "@/lib/edition";
import { ChoixStatut, Formateurs } from "./pilotage";
import { DepotFichiers } from "@/components/formation/depot-fichiers";
import { fichiersDeposes } from "@/lib/livrables/fichiers";
import { SECTIONS } from "@/lib/fiche/schema";
import { LIBELLES_SECTIONS } from "@/lib/fiche/texte";
import { Visionneuse } from "@/components/visionneuse";
import { CarteElearning } from "@/components/elearning/carte-formation";
import { codification } from "@/lib/codes-esme";
import { CarteCodeEsme } from "./code-esme";

const bouton = "rounded-xl px-4 py-2.5 text-sm font-bold";
const exportBtn = "rounded-lg px-3 py-1.5 text-sm font-bold text-nuit hover:bg-bleu hover:text-white";

export default async function PageProgramme({ params }: PageProps<"/programmes/[id]">) {
  const profil = await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p) notFound();

  const equipe = estEquipe(profil.role);
  const [editable, { data: attributions }, { data: formateurs }, { count: commentairesOuverts }, fichiers, code, { data: catalogue }] = await Promise.all([
    peutEditer(supabase, id),
    supabase.from("programme_formateurs").select("profils(id, nom, email)").eq("programme_id", id),
    equipe ? supabase.from("profils").select("id, nom, email").eq("role", "formateur").eq("actif", true).order("nom") : Promise.resolve({ data: [] }),
    supabase.from("commentaires").select("*", { count: "exact", head: true }).eq("programme_id", id).eq("resolu", false),
    fichiersDeposes(supabase, id, "fiche"),
    codification(supabase, id),
    supabase.from("catalogue_existant").select("ref, titre").eq("thematique", p.thematique ?? "").order("ref"),
  ]);
  const attribues = (attributions ?? []).map((a) => a.profils as unknown as { id: string; nom: string; email: string });
  const disponibles = (formateurs ?? []).filter((f) => !attribues.some((a) => a.id === f.id));

  const titre = p.fiche?.titre ?? "Programme";
  // Contrôle recalculé à chaque affichage : il suit les modifications de la fiche.
  const alertes = p.fiche ? controler(p.fiche) : [];
  const bloquantes = alertes.filter((a) => a.niveau === "bloquant");
  const attentions = alertes.filter((a) => a.niveau === "attention");

  return (
    <>
      <EnTete
        titre={p.ref ? `${p.ref}` : "Formation"}
        sousTitre={titre}
        actions={
          p.fiche && (
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/programmes/${p.id}/editer`} className={`${bouton} bg-bleu text-white hover:bg-nuit`}>{editable ? "Modifier rubrique par rubrique" : "Rubriques et commentaires"}</Link>
              <div role="group" aria-label="Exporter la fiche" className="flex items-center rounded-xl border border-gris bg-white p-1 shadow-sm">
                <span className="px-2 text-xs font-bold uppercase tracking-wider text-texte">Exporter</span>
                <a href={`/api/programmes/${p.id}/pdf`} aria-label="Exporter en PDF" className={exportBtn}>PDF</a>
                <a href={`/api/programmes/${p.id}/docx`} aria-label="Exporter en Word" className={exportBtn}>Word</a>
                <a href={`/api/programmes/${p.id}/pptx`} aria-label="Exporter en PowerPoint" className={exportBtn}>PowerPoint</a>
              </div>
              <div role="group" aria-label="Aperçus" className="flex items-center rounded-xl border border-gris bg-white p-1 shadow-sm">
                <span className="px-2 text-xs font-bold uppercase tracking-wider text-texte">Aperçu</span>
                <Visionneuse libelle="👁 Voir le PDF" titre={`Fiche ${p.ref ?? ""} : ${titre}`} src={`/api/programmes/${p.id}/pdf?apercu=1`} telecharger={`/api/programmes/${p.id}/pdf`} className={exportBtn} />
                <Link href={`/impression/programmes/${p.id}`} target="_blank" aria-label="Aperçu impression" className={exportBtn}>Impression</Link>
                <Link href={`/impression/programmes/${p.id}?format=catalogue`} target="_blank" aria-label="Page catalogue" className={exportBtn}>Catalogue</Link>
              </div>
            </div>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille>
        {p.fiche && <Pastille ton="prune">Catalogue {p.fiche.catalogue}</Pastille>}
        {p.fiche?.dispositifs.map((d) => <Pastille key={d} ton="gris">{d.replace("_", " / ").toUpperCase()}</Pastille>)}
        <Link href={`/programmes/${p.id}/versions`} className="text-sm font-semibold text-bleu underline">Version {p.versionCourante}</Link>
        {(commentairesOuverts ?? 0) > 0 && <Link href={`/programmes/${p.id}/editer`} className="text-sm font-semibold text-framboise-fonce underline">{commentairesOuverts} commentaire(s) ouvert(s)</Link>}
      </div>

      {p.fiche && editable && (
        <Carte className="mb-6">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 className="text-lg font-extrabold text-bleu">Modifier une rubrique</h2>
            <p className="text-sm text-texte">Cliquez ✎ pour taper le texte vous-même, ou ✦ pour le faire reformuler par l’IA.</p>
          </div>
          <ul className="mt-3 flex flex-wrap gap-2">
            {SECTIONS.filter((t) => p.sections[t]).map((t) => (
              <li key={t} className="flex items-center gap-0.5 rounded-full border border-gris bg-white py-0.5 pl-3 pr-1 text-sm shadow-sm transition hover:border-bleu/40 hover:shadow-md">
                <span className="mr-1 font-semibold">{LIBELLES_SECTIONS[t]}</span>
                <Link href={`/programmes/${p.id}/editer?rubrique=${t}`} aria-label={`Taper moi-même : ${LIBELLES_SECTIONS[t]}`} title="Taper moi-même" className="grid h-7 w-7 place-items-center rounded-full text-bleu hover:bg-bleu hover:text-white">✎</Link>
                <Link href={`/programmes/${p.id}/editer?rubrique=${t}&mode=ia`} aria-label={`Reformuler avec l’IA : ${LIBELLES_SECTIONS[t]}`} title="Reformuler avec l’IA" className="grid h-7 w-7 place-items-center rounded-full text-framboise-fonce hover:bg-framboise hover:text-white">✦</Link>
              </li>
            ))}
          </ul>
        </Carte>
      )}

      {!p.fiche ? (
        <div className="space-y-6">
          <Carte><p>Ce programme n’a pas encore de fiche rédigée.</p></Carte>
          {code && <Carte className={code.aValider || (!code.estCodeEsme && !code.refCatalogue && code.statut !== "publie") ? "border-l-8 border-framboise" : ""}><CarteCodeEsme c={code} equipe={equipe} catalogue={catalogue ?? []} /></Carte>}
        </div>
      ) : (
        <div className="grid gap-6 2xl:grid-cols-[820px_1fr]">
          <div className="overflow-x-auto rounded-2xl bg-gris/50 p-3">
            <div className="[&_.fiche-page]:shadow-lg"><FicheProgramme fiche={p.fiche} reference={p.ref} mentions={p.mentions} majLe={p.majLe} /></div>
          </div>
          <div className="space-y-6">
            {equipe && (
              <Carte>
                <h2 className="text-lg font-extrabold text-bleu">Circuit de validation</h2>
                <div className="mt-3"><ChoixStatut programmeId={p.id} statut={p.statut} /></div>
                <h3 className="mt-5 font-extrabold text-bleu">Formateurs attribués</h3>
                <p className="mb-2 text-sm text-texte">Ils voient ce programme et peuvent l’éditer tant qu’il est en brouillon ou en revue formateur.</p>
                <Formateurs programmeId={p.id} attribues={attribues} disponibles={disponibles} />
              </Carte>
            )}
            {code && <Carte className={code.aValider || (!code.estCodeEsme && !code.refCatalogue && code.statut !== "publie") ? "border-l-8 border-framboise" : ""}><CarteCodeEsme c={code} equipe={equipe} catalogue={catalogue ?? []} /></Carte>}
            <CarteElearning supabase={supabase} programmeId={p.id} role={profil.role} />
            <Carte className={bloquantes.length ? "border-l-8 border-framboise-fonce" : "border-l-8 border-bleu"}>
                <h2 className="text-lg font-extrabold text-bleu">Contrôle des règles ESME</h2>
                {!alertes.length && <p className="mt-2">Aucune anomalie détectée.</p>}
                <ul className="mt-2 space-y-1.5" data-testid="alertes">
                  {[...bloquantes, ...attentions].map((a, i) => (
                    <li key={i} className="flex gap-2">
                      <span className={a.niveau === "bloquant" ? "font-extrabold text-framboise-fonce" : "font-extrabold text-bleu"}>
                        {a.niveau === "bloquant" ? "À corriger" : "À vérifier"}
                      </span>
                      {a.message}
                    </li>
                  ))}
                </ul>
              </Carte>
            <Carte>
              <DepotFichiers id={p.id} rubrique="fiche" fichiers={fichiers} peutDeposer={equipe || editable} peutSupprimer={equipe} titre="Documents de la fiche" aide="Fiche retravaillée, version client, cahier des charges intra…" />
            </Carte>
            {p.fiche.note_conception && (
              <Carte>
                <h2 className="text-lg font-extrabold text-bleu">Note de conception</h2>
                <p className="mt-2 whitespace-pre-line">{p.fiche.note_conception}</p>
                <p className="mt-2 text-sm text-texte">Note interne, non publiée.</p>
              </Carte>
            )}
            {p.generation && (
              <Carte>
                <h2 className="text-lg font-extrabold text-bleu">Génération</h2>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="font-semibold">Idée de départ</dt><dd>{p.generation.idee}</dd>
                  <dt className="font-semibold">Modèle</dt><dd>{p.generation.modele}</dd>
                  <dt className="font-semibold">Jetons</dt>
                  <dd>
                    {p.generation.usage.entree ?? 0} en entrée, {p.generation.usage.sortie ?? 0} en sortie ;
                    cache : {p.generation.usage.cache_lu ?? 0} relus, {p.generation.usage.cache_ecrit ?? 0} écrits
                  </dd>
                </dl>
              </Carte>
            )}
          </div>
        </div>
      )}
    </>
  );
}
