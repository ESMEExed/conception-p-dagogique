import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { iaConfiguree } from "@/lib/ia/client";
import { DISPOSITIFS, ENJEUX, LIBELLE_DISPOSITIF, SECTEURS, type Dispositif } from "@/lib/idees/referentiel";
import { FLUX, FLUX_ACTIFS, LISTE_FLUX, STATUTS_NOTE } from "@/lib/veille/regles";
import { dernieresExecutions, fluxEnCours, listerNotes, metiersConnus, type Execution, type NoteVeille } from "@/lib/veille/veille";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { LancementVeille } from "./lancement";

// Le lancement manuel (server action) peut durer plusieurs minutes.
export const maxDuration = 300;

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-1.5 text-sm";
const date = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

export default async function PageVeille({ searchParams }: PageProps<"/veille">) {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const sp = await searchParams;
  const un = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const filtres = {
    flux: un(sp.flux), enjeu: un(sp.enjeu), secteur: un(sp.secteur), dispositif: un(sp.dispositif),
    metier: un(sp.metier), statut: un(sp.statut), q: un(sp.q),
  };
  const supabase = await supabaseServeur();
  const [notes, executions, metiers, enCours] = await Promise.all([listerNotes(supabase, filtres), dernieresExecutions(supabase), metiersConnus(supabase), fluxEnCours(supabase)]);
  const equipe = estEquipe(profil.role);
  const filtre = Object.values(filtres).some(Boolean);

  return (
    <>
      <EnTete
        titre="Veille"
        sousTitre={`${FLUX_ACTIFS.map((f) => FLUX[f].libelle).join(", ")} : des notes sourcées pour nourrir l’idéation. Pas d’URL, pas de fait.`}
        actions={equipe && (
          <Link href="/veille/nouvelle" className="rounded-full border-2 border-bleu px-5 py-2 font-bold text-bleu hover:bg-bleu hover:text-white">
            Saisir une note
          </Link>
        )}
      />

      {equipe && (
        <Carte className="mb-6">
          <h2 className="mb-1 text-lg font-extrabold text-bleu">Lancer une veille</h2>
          <p className="mb-4 text-sm text-texte">
            Claude cherche sur le web, lit les pages clés et rédige une note par flux. Un fait n’est conservé que si son URL a réellement été consultée ; sans source fiable, la note le dit.
            La veille complète est aussi lancée automatiquement chaque lundi à 5 h (UTC).
          </p>
          <LancementVeille iaDisponible={iaConfiguree()} enCours={enCours} />
        </Carte>
      )}

      <form className="mb-6 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Flux
          <select name="flux" defaultValue={filtres.flux ?? ""} className={champ}>
            <option value="">Tous</option>
            {LISTE_FLUX.map((f) => <option key={f} value={f}>{FLUX[f].libelle}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Enjeu
          <select name="enjeu" defaultValue={filtres.enjeu ?? ""} className={champ}>
            <option value="">Tous</option>
            {ENJEUX.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Secteur
          <select name="secteur" defaultValue={filtres.secteur ?? ""} className={champ}>
            <option value="">Tous</option>
            {SECTEURS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Dispositif
          <select name="dispositif" defaultValue={filtres.dispositif ?? ""} className={champ}>
            <option value="">Tous</option>
            {DISPOSITIFS.map(([c, l]) => <option key={c} value={c}>{l}</option>)}
          </select>
        </label>
        {metiers.length > 0 && (
          <label className="flex flex-col gap-1 text-sm font-semibold">Métier
            <select name="metier" defaultValue={filtres.metier ?? ""} className={champ}>
              <option value="">Tous</option>
              {metiers.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm font-semibold">Statut
          <select name="statut" defaultValue={filtres.statut ?? ""} className={champ}>
            <option value="">Non archivées</option>
            {Object.entries(STATUTS_NOTE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Titre contient
          <input name="q" defaultValue={filtres.q ?? ""} className={champ} />
        </label>
        <button className="rounded-full bg-nuit px-4 py-1.5 text-sm font-bold text-white">Filtrer</button>
        {filtre && <Link href="/veille" className="text-sm font-semibold text-bleu underline">Effacer les filtres</Link>}
      </form>

      {notes.length ? (
        <ul className="grid gap-4 lg:grid-cols-2" aria-label="Notes de veille">
          {notes.map((n) => <CarteNote key={n.id} n={n} />)}
        </ul>
      ) : (
        <Carte><p className="text-texte">{filtre ? "Aucune note ne correspond à ces filtres." : "Aucune note de veille pour l’instant."}</p></Carte>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-extrabold text-bleu">Derniers lancements</h2>
        {executions.length ? <Historique executions={executions} /> : <p className="text-texte">Aucun lancement pour l’instant.</p>}
      </section>
    </>
  );
}

function CarteNote({ n }: { n: NoteVeille }) {
  const tags = [...n.tags_enjeux, ...n.tags_secteurs, ...n.tags_dispositifs.map((d) => LIBELLE_DISPOSITIF[d as Dispositif] ?? d), ...n.tags_metiers];
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Pastille ton="prune">{FLUX[n.flux].libelle}</Pastille>
        {n.aucune_source && <Pastille ton="framboise">Aucune source trouvée</Pastille>}
        {n.statut !== "nouvelle" && <Pastille ton="gris">{STATUTS_NOTE[n.statut]}</Pastille>}
        <span className="text-texte">
          {date(n.date_veille)} · {n.origine === "manuelle" ? "saisie manuelle" : n.origine === "cron" ? "veille planifiée" : "recherche web"}
          {n.thematique && ` · ${n.thematique}`}
        </span>
      </div>
      <h3 className="text-lg font-bold leading-snug"><Link href={`/veille/${n.id}`} className="hover:underline">{n.titre}</Link></h3>
      <p className="line-clamp-3 text-sm text-texte">{n.resume}</p>
      <p className="text-sm font-semibold text-bleu">{n.veille_sources.length} source{n.veille_sources.length > 1 ? "s" : ""}</p>
      {tags.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
          {tags.map((t) => <li key={t} className="rounded-full bg-creme px-2.5 py-0.5 text-xs">{t}</li>)}
        </ul>
      )}
    </li>
  );
}

const LIBELLE_EXEC = { interrompue: "Interrompue", en_cours: "En cours", reussie: "Réussie", sans_source: "Sans source", echec: "Échec" } as const;
const TON_EXEC = { interrompue: "framboise", en_cours: "gris", reussie: "bleu", sans_source: "prune", echec: "framboise" } as const;

function Historique({ executions }: { executions: Execution[] }) {
  return (
    <Carte className="overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="bg-rose/60">
          <tr>
            <th className="px-4 py-2">Date</th><th className="px-4 py-2">Flux</th><th className="px-4 py-2">Déclencheur</th>
            <th className="px-4 py-2">Statut</th><th className="px-4 py-2">Faits retenus</th><th className="px-4 py-2">Faits écartés</th><th className="px-4 py-2">Détail</th>
          </tr>
        </thead>
        <tbody>
          {executions.map((e) => (
            <tr key={e.id} className="border-t border-gris">
              <td className="px-4 py-2 whitespace-nowrap">{new Date(e.debut).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" })}</td>
              <td className="px-4 py-2">{FLUX[e.flux].libelle}</td>
              <td className="px-4 py-2">{e.declencheur === "cron" ? "Planifié" : "Manuel"}</td>
              <td className="px-4 py-2"><Pastille ton={TON_EXEC[e.statut]}>{LIBELLE_EXEC[e.statut]}</Pastille></td>
              <td className="px-4 py-2">{e.faits_retenus}</td>
              <td className="px-4 py-2">{e.faits_rejetes}</td>
              <td className="px-4 py-2">
                {e.message}{" "}
                {e.note_id && <Link href={`/veille/${e.note_id}`} className="font-semibold text-bleu underline">Note</Link>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Carte>
  );
}
