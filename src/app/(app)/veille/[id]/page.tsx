import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { LIBELLE_DISPOSITIF, STATUTS_IDEE, type Dispositif, type StatutIdee } from "@/lib/idees/referentiel";
import { FLUX, STATUTS_NOTE } from "@/lib/veille/regles";
import { chargerNote } from "@/lib/veille/veille";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { changerStatutVeille, supprimerNote } from "../actions";

const ORIGINES = { manuelle: "Saisie manuelle", recherche_web: "Recherche web (lancement manuel)", cron: "Veille planifiée" } as const;
const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
const hote = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

export default async function PageNoteVeille({ params }: PageProps<"/veille/[id]">) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const { id } = await params;
  const supabase = await supabaseServeur();
  const note = await chargerNote(supabase, id);
  if (!note) notFound();
  const equipe = estEquipe(profil.role);
  const tags = [
    ["Enjeux", note.tags_enjeux],
    ["Secteurs", note.tags_secteurs],
    ["Dispositifs", note.tags_dispositifs.map((d) => LIBELLE_DISPOSITIF[d as Dispositif] ?? d)],
    ["Métiers", note.tags_metiers],
  ] as const;

  return (
    <>
      <EnTete
        titre={note.titre}
        sousTitre={`Veille ${FLUX[note.flux].libelle.toLowerCase()} du ${jour(note.date_veille)}`}
        actions={<Link href="/veille" className="font-semibold text-bleu underline">Retour à la veille</Link>}
      />

      {note.aucune_source && (
        <p role="status" className="mb-6 rounded-xl border-l-8 border-framboise bg-white p-4 font-semibold">
          Aucune source vérifiable n’a été trouvée : cette note ne rapporte aucun fait.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Carte>
            <h2 className="mb-2 text-xl font-extrabold text-bleu">Synthèse</h2>
            <p className="whitespace-pre-line leading-relaxed">{note.resume || "—"}</p>
          </Carte>

          {note.veille_sources.length > 0 && (
            <Carte>
              <h2 className="mb-3 text-xl font-extrabold text-bleu">Faits et sources ({note.veille_sources.length})</h2>
              <ol className="space-y-4" aria-label="Faits sourcés">
                {note.veille_sources.map((s, i) => (
                  <li key={s.id} className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-bleu text-sm font-bold text-white">{i + 1}</span>
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold">{s.fait || s.titre}</p>
                      {s.extrait_cite && <blockquote className="border-l-4 border-rose pl-3 text-sm italic text-texte">« {s.extrait_cite} »</blockquote>}
                      <p className="text-sm">
                        <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-all font-semibold text-bleu underline">
                          {s.titre || hote(s.url)}
                        </a>
                        <span className="text-texte"> · {hote(s.url)} · consulté le {jour(s.date_consultation)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </Carte>
          )}

          <Carte>
            <h2 className="mb-3 text-xl font-extrabold text-bleu">Idées liées</h2>
            {note.idees.length ? (
              <ul className="space-y-2">
                {note.idees.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2">
                    <Link href={`/idees/${i.id}`} className="font-semibold text-bleu underline">{i.titre}</Link>
                    <Pastille ton="gris">{STATUTS_IDEE[i.statut as StatutIdee] ?? i.statut}</Pastille>
                    {i.score_total != null && <span className="text-sm text-texte">{i.score_total}/100</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-texte">Aucune idée ne s’appuie encore sur cette note.</p>
            )}
            {equipe && !note.aucune_source && (
              <Link href={`/idees/generer?veille=${note.id}`} className="mt-4 inline-block rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">
                Générer des idées à partir de cette note
              </Link>
            )}
          </Carte>
        </div>

        <aside className="space-y-6">
          <Carte>
            <dl className="space-y-3 text-sm">
              <div><dt className="font-bold">Flux</dt><dd>{FLUX[note.flux].libelle}</dd></div>
              <div><dt className="font-bold">Statut</dt><dd>{STATUTS_NOTE[note.statut]}</dd></div>
              <div><dt className="font-bold">Origine</dt><dd>{ORIGINES[note.origine]}</dd></div>
              {note.date_publication && <div><dt className="font-bold">Source la plus récente</dt><dd>{jour(note.date_publication)}</dd></div>}
              {note.thematique && <div><dt className="font-bold">Thématique</dt><dd>{note.thematique}</dd></div>}
              {tags.map(([l, v]) => v.length > 0 && (
                <div key={l}>
                  <dt className="font-bold">{l}</dt>
                  <dd className="mt-1 flex flex-wrap gap-1.5">{v.map((t) => <span key={t} className="rounded-full bg-creme px-2.5 py-0.5 text-xs">{t}</span>)}</dd>
                </div>
              ))}
            </dl>
          </Carte>
          {equipe && (
            <Carte className="space-y-3">
              <form action={changerStatutVeille.bind(null, note.id)} className="flex flex-wrap gap-2">
                {(Object.keys(STATUTS_NOTE) as (keyof typeof STATUTS_NOTE)[]).filter((s) => s !== note.statut).map((s) => (
                  <button key={s} name="statut" value={s} className="rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white">
                    {s === "archivee" ? "Archiver" : s === "lue" ? "Marquer comme lue" : "Marquer comme nouvelle"}
                  </button>
                ))}
              </form>
              <form action={supprimerNote.bind(null, note.id)}>
                <button className="text-sm font-semibold text-framboise-fonce underline">Supprimer la note</button>
              </form>
            </Carte>
          )}
        </aside>
      </div>
    </>
  );
}
