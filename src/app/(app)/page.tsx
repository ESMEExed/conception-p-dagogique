import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { Carte, LIBELLES_STATUTS, Pastille } from "@/components/ui";
import { Icone } from "@/components/icone";
import { Compteur } from "@/components/compteur";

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

  const [{ data: programmes }, idees, notes] = await Promise.all([
    supabase.from("programmes").select("id, ref, titre, statut, updated_at").order("updated_at", { ascending: false }),
    supabase.from("idees").select("*", { count: "exact", head: true }),
    supabase.from("veille_notes").select("*", { count: "exact", head: true }),
  ]);
  const parStatut = Object.keys(LIBELLES_STATUTS).map((s) => ({
    statut: s, n: programmes?.filter((p) => p.statut === s).length ?? 0,
  }));

  const total = programmes?.length ?? 0;
  const equipe = estEquipe(profil.role);
  const prenom = profil.nom.split(" ")[0];
  const heure = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", timeZone: "Europe/Paris" }).format(new Date()));
  const salut = heure >= 18 || heure < 5 ? "Bonsoir" : "Bonjour";
  const TEINTES: Record<string, string> = {
    brouillon: "from-gris to-gris/40", revue_formateur: "from-lilas to-rose",
    valide_pedagogie: "from-prune to-lilas", publie: "from-bleu to-framboise",
  };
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
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-sm font-semibold text-rose">
              <Icone nom="etincelle" className="h-4 w-4" /> ESME Forge · atelier de conception
            </p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight">{salut} {prenom}</h1>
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

      <div className="cascade grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {parStatut.map(({ statut, n }) => (
          <Link key={statut} href="/programmes" className="carte-survol rounded-2xl border border-white/70 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-texte">{LIBELLES_STATUTS[statut]}</p>
            <p className="mt-1 text-4xl font-extrabold tracking-tight text-nuit"><Compteur valeur={n} /></p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-creme">
              <div className={`h-full rounded-full bg-gradient-to-r ${TEINTES[statut]}`} style={{ width: `${total ? Math.max(4, Math.round((n / total) * 100)) : 0}%` }} />
            </div>
            <p className="mt-2 text-xs text-texte">{total ? Math.round((n / total) * 100) : 0} % des formations</p>
          </Link>
        ))}
      </div>

      {profil.role !== "formateur" && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Link href="/veille" className="carte-survol flex items-center gap-4 rounded-2xl border border-white/70 bg-white p-5 shadow-sm">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-prune/10 text-prune"><Icone nom="veille" className="h-6 w-6" /></span>
            <span><span className="block text-3xl font-extrabold text-prune"><Compteur valeur={notes.count ?? 0} /></span><span className="text-texte">Notes de veille</span></span>
          </Link>
          <Link href="/idees" className="carte-survol flex items-center gap-4 rounded-2xl border border-white/70 bg-white p-5 shadow-sm">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-framboise/15 text-framboise-fonce"><Icone nom="idees" className="h-6 w-6" /></span>
            <span><span className="block text-3xl font-extrabold text-prune"><Compteur valeur={idees.count ?? 0} /></span><span className="text-texte">Idées de formation</span></span>
          </Link>
        </div>
      )}

      {equipe && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-extrabold">Actions rapides</h2>
          <div className="cascade grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {ACTIONS.map((a) => (
              <Link key={a.href} href={a.href} className="carte-survol group flex flex-col gap-3 rounded-2xl border border-white/70 bg-white p-5 shadow-sm">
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

      <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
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
