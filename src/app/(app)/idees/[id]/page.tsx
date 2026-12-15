import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { iaConfiguree } from "@/lib/ia/client";
import { chargerIdee, criteres } from "@/lib/idees/idees";
import { LIBELLE_DISPOSITIF, STATUTS_IDEE, TONS_STATUT } from "@/lib/idees/referentiel";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { BarreScore } from "../barre-score";
import { developperEnBrouillon, supprimerIdee } from "../actions";
import { ChangerStatut } from "./statut";

const ORIGINES: Record<string, string> = { libre: "Saisie libre ou notes de terrain", veille: "Notes de veille", mcp: "Serveur MCP", import: "Import" };

export default async function PageIdee({ params }: PageProps<"/idees/[id]">) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [idee, crit] = await Promise.all([chargerIdee(supabase, id), criteres(supabase)]);
  if (!idee) notFound();
  const equipe = estEquipe(profil.role);
  const exclue = Boolean(idee.motif_rejet?.startsWith("Thématique hors périmètre"));
  const repere = new Map(idee.notes.map((n, i) => [n.id, i + 1]));

  return (
    <>
      <EnTete
        titre={idee.titre}
        sousTitre={idee.description || undefined}
        actions={<Link href="/idees" className="font-semibold text-bleu underline">Retour aux idées</Link>}
      />

      {idee.objectif && (
        <p className="mb-6 rounded-xl border-l-8 border-bleu bg-white p-4">
          <strong className="text-bleu">Objectif.</strong> {idee.objectif}
        </p>
      )}
      {idee.motif_rejet && (
        <p role="alert" className="mb-6 rounded-xl border-l-8 border-framboise bg-white p-4 font-semibold text-framboise-fonce">
          Idée rejetée : {idee.motif_rejet}
        </p>
      )}
      {idee.alerte_plateau && (
        <p className="mb-6 rounded-xl border-l-8 border-prune bg-white p-4">
          <strong className="text-prune">Alerte plateau technique.</strong> Cette formation suppose de manipuler des équipements : ESME n’a pas de plateau en dehors de la fabrication additive. À réaliser « via partenaire / site employeur » ou à reformuler.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Carte>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-xl font-extrabold text-bleu">Note de pertinence</h2>
              <p className="text-3xl font-extrabold text-bleu" data-testid="score-total">
                {idee.score_total ?? "—"}<span className="text-lg font-semibold text-texte"> / 100</span>
              </p>
            </div>
            <ul className="mt-4 space-y-4">
              {crit.map((c) => {
                const s = idee.scores.find((x) => x.critere === c.code);
                return (
                  <li key={c.code}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{c.libelle}</span>
                      <BarreScore valeur={s ? s.note : null} max={s?.poids ?? c.poids} libelle={c.libelle} />
                    </div>
                    {s?.justification && <p className="mt-1 text-sm text-texte">{s.justification}</p>}
                  </li>
                );
              })}
            </ul>
            {idee.scores.some((s) => crit.find((c) => c.code === s.critere)?.poids !== s.poids) && (
              <p className="mt-4 text-sm text-texte">Des poids ont changé depuis la notation : les notes affichées sont sur les poids en vigueur lors de la notation.</p>
            )}
          </Carte>

          <Carte>
            <h2 className="text-xl font-extrabold text-bleu">Arguments</h2>
            {idee.arguments.length ? (
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                {idee.arguments.map((a, i) => (
                  <li key={i}>
                    {a.texte}
                    {a.note_ids.length > 0 && (
                      <span className="ml-1 text-sm font-semibold text-bleu">
                        {a.note_ids.map((n) => (repere.has(n) ? <a key={n} href={`#note-${n}`} className="ml-1 underline">[N{repere.get(n)}]</a> : null))}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            ) : <p className="mt-2 text-texte">Aucun argument.</p>}
            <h2 className="mt-6 text-xl font-extrabold text-bleu">Risques et points de vigilance</h2>
            {idee.risques.length ? (
              <ul className="mt-3 space-y-1">
                {idee.risques.map((r, i) => <li key={i} className="flex gap-2"><span className="font-extrabold text-framboise">›</span>{r}</li>)}
              </ul>
            ) : <p className="mt-2 text-texte">Aucun risque identifié.</p>}
          </Carte>

          {idee.notes.length > 0 && (
            <Carte>
              <h2 className="text-xl font-extrabold text-bleu">Notes de veille liées</h2>
              <ol className="mt-3 space-y-3">
                {idee.notes.map((n, i) => (
                  <li key={n.id} id={`note-${n.id}`}>
                    <p className="font-semibold">[N{i + 1}] {n.titre} <span className="text-xs font-normal text-texte">({n.flux})</span></p>
                    {n.resume && <p className="text-sm text-texte">{n.resume}</p>}
                    {n.sources.map((s) => (
                      <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block truncate text-sm text-bleu underline">{s.titre || s.url}</a>
                    ))}
                  </li>
                ))}
              </ol>
            </Carte>
          )}
        </div>

        <aside className="space-y-6">
          <Carte>
            <dl className="space-y-3 text-sm">
              <div><dt className="font-semibold text-texte">Statut</dt><dd><Pastille ton={TONS_STATUT[idee.statut]}>{STATUTS_IDEE[idee.statut]}</Pastille></dd></div>
              <div><dt className="font-semibold text-texte">Catalogue</dt><dd className="font-bold">{idee.catalogue === "niche" ? "Niche" : "Socle"}</dd></div>
              <div><dt className="font-semibold text-texte">Enjeu</dt><dd>{idee.enjeu}</dd></div>
              {idee.secteur && <div><dt className="font-semibold text-texte">Secteur</dt><dd>{idee.secteur}</dd></div>}
              <div><dt className="font-semibold text-texte">Thématique</dt><dd>{idee.thematique ?? "À déterminer"}</dd></div>
              {idee.public_cible && <div><dt className="font-semibold text-texte">Public cible</dt><dd>{idee.public_cible}</dd></div>}
              {idee.dispositifs.length > 0 && <div><dt className="font-semibold text-texte">Dispositifs</dt><dd>{idee.dispositifs.map((d) => LIBELLE_DISPOSITIF[d]).join(", ")}</dd></div>}
              {idee.duree_indicative && <div><dt className="font-semibold text-texte">Durée indicative</dt><dd>{idee.duree_indicative}</dd></div>}
              <div><dt className="font-semibold text-texte">Origine</dt><dd>{ORIGINES[idee.origine] ?? idee.origine}{idee.modele ? " · générée par IA" : ""}</dd></div>
            </dl>
          </Carte>

          {idee.programme && (
            <Carte className="border-l-8 border-prune">
              <p className="text-sm font-semibold text-texte">Développée en programme</p>
              <Link href={`/programmes/${idee.programme.id}`} className="font-bold text-bleu underline">{idee.programme.ref ?? "Sans réf."} · {idee.programme.titre}</Link>
            </Carte>
          )}

          {equipe && (
            <Carte className="space-y-5">
              <ChangerStatut id={idee.id} statut={idee.statut} verrouillee={exclue || idee.statut === "developpee"} />
              {!idee.programme && !exclue && idee.statut !== "rejetee" && (
                <div className="space-y-2 border-t-2 border-gris pt-4">
                  <p className="font-semibold">Développer en programme</p>
                  {iaConfiguree() && (
                    <Link href={`/programmes/nouveau?idee=${idee.id}`} className="block rounded-full bg-bleu px-4 py-2 text-center text-sm font-bold text-white hover:bg-nuit">
                      Concevoir la fiche avec Claude
                    </Link>
                  )}
                  <form action={developperEnBrouillon.bind(null, idee.id)}>
                    <button disabled={!idee.thematique} className="w-full rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-50">
                      Créer un brouillon de fiche
                    </button>
                  </form>
                  {!idee.thematique && <p className="text-xs text-texte">Choisissez d’abord une thématique (Modifier).</p>}
                </div>
              )}
              <div className="flex flex-wrap gap-3 border-t-2 border-gris pt-4 text-sm">
                <Link href={`/idees/${idee.id}/modifier`} className="font-semibold text-bleu underline">Modifier</Link>
                <form action={supprimerIdee.bind(null, idee.id)}>
                  <button className="font-semibold text-framboise-fonce underline">Supprimer</button>
                </form>
              </div>
            </Carte>
          )}
        </aside>
      </div>
    </>
  );
}
