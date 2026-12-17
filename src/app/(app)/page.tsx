import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { Carte, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { Icone } from "@/components/icone";
import { Compteur } from "@/components/compteur";
import { Anneau, Barres, COULEURS, CourbeActivite, Sparkline } from "@/components/graphiques";
import { depuisSemaines, parSemaine, repartition, tendance } from "@/lib/analytique";
import { chargerCouverture, compterCouverture, LIVRABLES } from "@/lib/couverture";
import { PastillesLivrables } from "@/components/livrables-presents";

const ENJEUX = [
  "Transition énergétique",
  "IA et transformation numérique",
  "Cybersécurité et résilience",
  "Performance industrielle",
  "Management et leadership de la transformation",
  "Gestion de projet et ingénierie",
];

export default async function TableauDeBord({ searchParams }: PageProps<"/">) {
  const profil = await exigerRole();
  const { refus } = await searchParams;
  const supabase = await supabaseServeur();

  const SEMAINES = 12;
  const depuis = depuisSemaines(SEMAINES);
  const [{ data: programmes }, idees, notes, { data: ideesRecentes }, { data: notesRecentes }, { data: thematiques }, couverture] = await Promise.all([
    supabase.from("programmes").select("id, ref, titre, statut, thematique, duree_heures, created_at, updated_at").order("updated_at", { ascending: false }),
    supabase.from("idees").select("*", { count: "exact", head: true }),
    supabase.from("veille_notes").select("*", { count: "exact", head: true }),
    supabase.from("idees").select("created_at").gte("created_at", depuis),
    supabase.from("veille_notes").select("created_at").gte("created_at", depuis),
    supabase.from("thematiques").select("code, libelle"),
    chargerCouverture(supabase),
  ]);
  const sFormations = parSemaine((programmes ?? []).map((p) => p.created_at), SEMAINES);
  const sIdees = parSemaine((ideesRecentes ?? []).map((i) => i.created_at), SEMAINES);
  const sNotes = parSemaine((notesRecentes ?? []).map((n) => n.created_at), SEMAINES);
  const libelleTheme = new Map((thematiques ?? []).map((t) => [t.code, t.libelle]));
  const domaines = repartition(programmes ?? [], (p) => (p.thematique ? libelleTheme.get(p.thematique) ?? p.thematique : "Sans domaine"), 6);
  const heures = Math.round((programmes ?? []).reduce((s, p) => s + Number(p.duree_heures ?? 0), 0));
  const COULEUR_STATUT: Record<string, string> = { brouillon: "#a9b6d3", revue_formateur: COULEURS.lilas, valide_pedagogie: COULEURS.framboise, publie: COULEURS.bleu };
  const parStatut = Object.keys(LIBELLES_STATUTS).map((s) => ({
    statut: s, n: programmes?.filter((p) => p.statut === s).length ?? 0,
  }));

  const total = programmes?.length ?? 0;
  const publiees = parStatut.find((x) => x.statut === "publie")?.n ?? 0;
  const sPubliees = parSemaine((programmes ?? []).filter((p) => p.statut === "publie").map((p) => p.created_at), SEMAINES);
  const nbLivrables = compterCouverture((programmes ?? []).map((p) => p.id), couverture);
  const parRef = [...(programmes ?? [])].sort((a, b) => (a.ref ?? "~").localeCompare(b.ref ?? "~", "fr", { numeric: true }));
  const equipe = estEquipe(profil.role);
  const prenom = profil.nom.split(" ")[0];
  const heure = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", timeZone: "Europe/Paris" }).format(new Date()));
  const salut = heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";
  const ACTIONS = [
    { href: "/idees/generer", titre: "Trouver des idées avec l’IA", texte: "À partir de la veille et des enjeux ESME", icone: "etincelle" as const },
    { href: "/programmes/nouveau", titre: "Concevoir une formation", texte: "Fiche, déroulé, support et exercices", icone: "formations" as const },
    { href: "/veille", titre: "Consulter la veille", texte: "Métiers, réglementation, opportunités", icone: "veille" as const },
    { href: "/cartographie", titre: "Voir la cartographie", texte: "L’offre par domaine, en un coup d’œil", icone: "cartographie" as const },
  ];

  return (
    <>
      <section className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-nuit via-bleu to-prune p-8 text-white shadow-xl shadow-nuit/20">
        <div aria-hidden="true" className="trame-claire pointer-events-none absolute inset-0 opacity-40" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-framboise/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-96 rounded-full bg-[#5b8cff]/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-sm font-semibold text-rose">
              <Icone nom="etincelle" className="h-4 w-4" /> ESME Forge · atelier de conception
            </p>
            <h1 className="texte-lueur mt-2 text-4xl font-extrabold tracking-tight">{salut} {prenom}</h1>
            <p className="mt-2 text-white/80">
              {profil.role === "formateur"
                ? "Retrouvez ici les programmes qui vous sont attribués."
                : "De la veille à la fiche catalogue : l’état de l’atelier."}
            </p>
            {equipe && (
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/programmes/nouveau" className="flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 font-bold text-nuit shadow-lg hover:-translate-y-0.5">
                  <Icone nom="plus" className="h-4 w-4" /> Nouvelle formation
                </Link>
                <Link href="/idees/generer" className="bouton-ia flex items-center gap-2 rounded-xl px-5 py-2.5 font-bold text-white ring-1 ring-white/30">
                  <Icone nom="etincelle" className="h-4 w-4" /> Idées par l’IA
                </Link>
              </div>
            )}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/fiche-prog/png/logo-blanc.png" alt="ESME Executive Education" className="h-28 w-auto opacity-95 drop-shadow-lg" />
        </div>
      </section>
      {refus && (
        <p role="alert" className="mb-6 rounded-xl bg-rose/50 p-4">Cette page est réservée à un autre rôle.</p>
      )}

      <div className={`cascade grid gap-4 sm:grid-cols-2 ${profil.role !== "formateur" ? "xl:grid-cols-5" : "xl:grid-cols-4"}`}>
        {[
          { titre: "Formations publiées", valeur: publiees, serie: sPubliees.map((x) => x.n), couleur: COULEURS.bleu, href: "/programmes?etat=publiee", note: `au catalogue, sur ${total} formations` },
          { titre: "Formations", valeur: total, serie: sFormations.map((x) => x.n), couleur: COULEURS.ciel, href: "/programmes", note: "créées sur 12 semaines" },
          { titre: "En conception", valeur: (parStatut.find((x) => x.statut === "brouillon")?.n ?? 0) + (parStatut.find((x) => x.statut === "revue_formateur")?.n ?? 0), serie: sFormations.map((x) => x.n), couleur: COULEURS.lilas, href: "/programmes?etat=conception", note: "brouillon et revue formateur" },
          ...(profil.role !== "formateur" ? [
            { titre: "Idées de formation", valeur: idees.count ?? 0, serie: sIdees.map((x) => x.n), couleur: COULEURS.framboise, href: "/idees", note: "nouvelles sur 12 semaines" },
            { titre: "Notes de veille", valeur: notes.count ?? 0, serie: sNotes.map((x) => x.n), couleur: COULEURS.prune, href: "/veille", note: "collectées sur 12 semaines" },
          ] : [
            { titre: "Heures de formation", valeur: heures, serie: sFormations.map((x) => x.n), couleur: COULEURS.framboise, href: "/programmes", note: "cumulées" },
          ]),
        ].map((k, i) => {
          const t = tendance(k.serie);
          return (
            <Link key={k.titre} href={k.href} className="carte-survol bord-lumineux verre group rounded-2xl p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-texte">{k.titre}</p>
                {t !== null && (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t >= 0 ? "bg-bleu/10 text-bleu" : "bg-framboise/15 text-framboise-fonce"}`}>
                    {t >= 0 ? "↗" : "↘"} {Math.abs(t)} %
                  </span>
                )}
              </div>
              <p className="mt-1 text-4xl font-extrabold tracking-tight text-nuit"><Compteur valeur={k.valeur} /></p>
              <div className="mt-2"><Sparkline serie={k.serie} couleur={k.couleur} id={`k${i}`} /></div>
              <p className="mt-1 text-xs text-texte">{k.note}</p>
            </Link>
          );
        })}
      </div>


      <Carte className="bord-lumineux mt-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-extrabold text-nuit">Livrables par formation</h2>
          <Link href="/programmes" className="text-sm font-bold text-bleu hover:underline">Filtrer dans Formations →</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {LIVRABLES.map(([l, libelle]) => {
            const n = nbLivrables[l];
            const pct = total ? Math.round((n / total) * 100) : 0;
            return (
              <div key={l} className="rounded-xl bg-creme/60 p-3">
                <p className="text-sm font-semibold text-texte">{libelle}</p>
                <p className="mt-1 text-2xl font-extrabold text-nuit">{n}<span className="text-base font-bold text-texte"> / {total}</span></p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-gris/60" role="img" aria-label={`${pct} % des formations`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-bleu to-framboise" style={{ width: `${pct}%` }} />
                </div>
                {l === "deroule" && (
                  <p className="mt-2 text-xs text-texte">
                    dont <Link href="/programmes?deroule=retravaille" className="font-bold text-bleu hover:underline">{nbLivrables.deroules_retravailles} retravaillé{nbLivrables.deroules_retravailles > 1 ? "s" : ""}</Link>
                    {" "}et <Link href="/programmes?deroule=depart" className="font-bold text-bleu hover:underline">{n - nbLivrables.deroules_retravailles} de départ</Link> (construits à partir de la fiche)
                  </p>
                )}
                <p className="mt-2 flex gap-3 text-xs font-bold">
                  <Link href={`/programmes?${l}=avec`} className="text-bleu hover:underline">Avec ({n})</Link>
                  <Link href={`/programmes?${l}=sans`} className="text-framboise-fonce hover:underline">Sans ({total - n})</Link>
                </p>
              </div>
            );
          })}
        </div>
        {total > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-bold text-bleu">Voir le détail formation par formation</summary>
            <div className="mt-3 max-h-[28rem] overflow-auto rounded-xl border border-gris/60">
              <table className="w-full text-left text-sm">
                <thead className="entete-tableau sticky top-0">
                  <tr><th className="px-3 py-2">Réf.</th><th>Formation</th><th>Statut</th><th className="pr-3">Livrables</th></tr>
                </thead>
                <tbody className="divide-y divide-gris/60">
                  {parRef.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 font-bold text-bleu">{p.ref ?? "—"}</td>
                      <td><Link href={`/programmes/${p.id}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{p.titre}</Link></td>
                      <td><Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille></td>
                      <td className="py-2 pr-3"><PastillesLivrables presents={couverture.presents.get(p.id)} retravaille={couverture.retravailles.has(p.id)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </Carte>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Carte className="bord-lumineux">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold text-nuit">Activité de l’atelier</h2>
            <span className="rounded-full bg-bleu/8 px-3 py-1 text-xs font-bold text-bleu">12 dernières semaines</span>
          </div>
          <CourbeActivite
            semaines={sFormations.map((x) => x.debut)}
            series={[
              { nom: "Formations", couleur: COULEURS.bleu, valeurs: sFormations.map((x) => x.n) },
              ...(profil.role !== "formateur" ? [
                { nom: "Idées", couleur: COULEURS.framboise, valeurs: sIdees.map((x) => x.n) },
                { nom: "Notes de veille", couleur: COULEURS.lilas, valeurs: sNotes.map((x) => x.n) },
              ] : []),
            ]}
          />
        </Carte>
        <Carte className="bord-lumineux">
          <h2 className="mb-4 text-lg font-extrabold text-nuit">Formations par statut</h2>
          <Anneau libelle="formations" total={total} parts={parStatut.map(({ statut, n }) => ({ nom: LIBELLES_STATUTS[statut], n, couleur: COULEUR_STATUT[statut] }))} />
        </Carte>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Carte className="bord-lumineux">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold text-nuit">Formations par domaine</h2>
            <Link href="/cartographie" className="text-sm font-bold text-bleu hover:underline">Cartographie →</Link>
          </div>
          {domaines.length ? <Barres lignes={domaines.map((d) => ({ nom: d.cle, n: d.n }))} /> : <p className="text-texte">Aucune formation pour l’instant.</p>}
        </Carte>
        <Carte className="relative overflow-hidden bg-gradient-to-br from-nuit via-bleu to-[#0f1a4a] text-white">
          <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#5b8cff]/35 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-10 h-48 w-48 rounded-full bg-framboise/25 blur-3xl" />
          <p className="relative text-xs font-bold uppercase tracking-[0.18em] text-rose">Volume pédagogique</p>
          <p className="texte-lueur relative mt-2 text-5xl font-extrabold tracking-tight"><Compteur valeur={heures} /> h</p>
          <p className="relative mt-1 text-white/75">de formation conçues, toutes formations confondues</p>
          <div className="relative mt-6 grid grid-cols-2 gap-3">
            {parStatut.map(({ statut, n }) => (
              <div key={statut} className="rounded-xl bg-white/8 px-3 py-2 ring-1 ring-white/10 backdrop-blur">
                <p className="text-2xl font-extrabold"><Compteur valeur={n} /></p>
                <p className="text-xs text-white/70">{LIBELLES_STATUTS[statut]}</p>
              </div>
            ))}
          </div>
        </Carte>
      </div>

      {equipe && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-extrabold">Actions rapides</h2>
          <div className="cascade grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {ACTIONS.map((a) => (
              <Link key={a.href} href={a.href} className="carte-survol group flex flex-col gap-3 rounded-2xl verre p-5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-bleu to-prune text-white shadow-md shadow-bleu/20">
                  <Icone nom={a.icone} className="h-5 w-5" />
                </span>
                <span className="font-bold text-nuit">{a.titre}</span>
                <span className="text-sm text-texte">{a.texte}</span>
                <span className="mt-auto flex items-center gap-1 text-sm font-bold text-bleu">
                  Ouvrir <Icone nom="fleche" className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Carte>
          <h2 className="mb-4 text-xl font-extrabold">{profil.role === "formateur" ? "Mes programmes" : "Derniers programmes modifiés"}</h2>
          {programmes?.length ? (
            <ul className="-mx-2">
              {programmes.slice(0, 8).map((p) => (
                <li key={p.id}>
                  <Link href={`/programmes/${p.id}`} className="group flex items-center justify-between gap-4 rounded-xl px-2 py-2.5 hover:bg-creme">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="w-20 shrink-0 font-bold text-bleu">{p.ref ?? "—"}</span>
                      <span className="truncate">{p.titre}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille>
                      <Icone nom="fleche" className="h-4 w-4 text-texte/0 transition group-hover:translate-x-0.5 group-hover:text-bleu" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-texte">Aucun programme pour l’instant.</p>
          )}
          <Link href="/programmes" className="mt-4 inline-flex items-center gap-1 font-bold text-bleu underline-offset-4 hover:underline">Toutes les formations <Icone nom="fleche" className="h-4 w-4" /></Link>
        </Carte>
        <Carte className="relative overflow-hidden bg-gradient-to-br from-bleu to-nuit text-white">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-framboise/30 blur-3xl" />
          <h2 className="relative text-xl font-extrabold">Nos 6 enjeux prioritaires</h2>
          <ul className="relative mt-4 space-y-2.5">
            {ENJEUX.map((e) => <li key={e} className="flex gap-2"><span className="font-extrabold text-framboise">›</span>{e}</li>)}
          </ul>
          <p className="relative mt-6 text-sm text-gris">Maîtrise · Terrain · Opérationnalité</p>
        </Carte>
      </div>
    </>
  );
}
