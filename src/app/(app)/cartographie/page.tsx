import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { construireCarte, type ElementCarte } from "@/lib/cartographie";
import { EnTete, LIBELLES_STATUTS } from "@/components/ui";
import { FLUX, type Flux } from "@/lib/veille/regles";

const formatDuree = (j: number) => (j === 0.5 ? "½ j" : `${String(j).replace(".", ",")} j`);

export default async function PageCartographie({ searchParams }: PageProps<"/cartographie">) {
  await exigerRole();
  const { voir } = await searchParams;
  const filtre = (Array.isArray(voir) ? voir[0] : voir) ?? "tout";
  const supabase = await supabaseServeur();

  const [familles, thematiques, catalogue, programmes, idees, veille] = await Promise.all([
    supabase.from("familles").select("code, libelle, couleur_bandeau, couleur_titre, ordre"),
    supabase.from("thematiques").select("code, libelle, famille, ordre"),
    supabase.from("catalogue_existant").select("ref, titre, thematique, duree_jours"),
    supabase.from("programmes").select("id, ref, titre, thematique, statut"),
    // vide pour un formateur (RLS) ; les idées rejetées sortent de la carte
    supabase.from("idees").select("id, titre, thematique, score_total, catalogue").neq("statut", "rejetee"),
    // signaux de veille rattachés à une thématique, hors notes archivées ou sans source
    supabase.from("veille_notes").select("id, titre, thematique, flux, date_veille")
      .not("thematique", "is", null).eq("aucune_source", false).neq("statut", "archivee")
      .order("date_veille", { ascending: false }).limit(200),
  ]);

  const elements: ElementCarte[] = [
    ...(catalogue.data ?? []).map((c) => ({
      cle: `c-${c.ref}`, type: "catalogue" as const, ref: c.ref, titre: c.titre, thematique: c.thematique,
      detail: formatDuree(Number(c.duree_jours)),
    })),
    ...(programmes.data ?? []).map((p) => ({
      cle: `p-${p.id}`, type: "programme" as const, ref: p.ref, titre: p.titre, thematique: p.thematique,
      detail: LIBELLES_STATUTS[p.statut], lien: `/programmes/${p.id}`,
    })),
    ...(idees.data ?? []).map((i) => ({
      cle: `i-${i.id}`, type: "idee" as const, ref: null, titre: i.titre, thematique: i.thematique,
      detail: [i.catalogue === "niche" ? "Niche" : "Socle", i.score_total != null ? `${i.score_total}/100` : null].filter(Boolean).join(" · "),
      lien: `/idees/${i.id}`,
    })),
    ...(veille.data ?? []).map((v) => ({
      cle: `v-${v.id}`, type: "veille" as const, ref: null, titre: v.titre, thematique: v.thematique,
      detail: `${FLUX[v.flux as Flux].libelle} · ${new Date(v.date_veille).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}`,
      lien: `/veille/${v.id}`,
    })),
  ];

  const types = ["catalogue", "programme", "idee", "veille"] as const;
  const type = types.find((t) => t === filtre);
  const { colonnes, sansThematique } = construireCarte(familles.data ?? [], thematiques.data ?? [], elements, type);
  const filtres = [
    { v: "tout", l: "Tout" }, { v: "catalogue", l: "Catalogue 2027" }, { v: "programme", l: "En conception" }, { v: "idee", l: "Idées" }, { v: "veille", l: "Veille" },
  ];

  return (
    <>
      <EnTete
        titre="Cartographie de l’offre"
        sousTitre="Vue par domaine : formations au catalogue, programmes en conception, idées et signaux de veille, pour repérer les doublons, les zones vides et les sujets qui montent."
      />
      <div className="mb-5 flex flex-wrap items-center gap-6">
        <nav aria-label="Filtrer la cartographie" className="flex gap-2">
          {filtres.map((f) => (
            <Link key={f.v} href={f.v === "tout" ? "/cartographie" : `/cartographie?voir=${f.v}`}
              aria-current={filtre === f.v ? "true" : undefined}
              className={`rounded-full px-4 py-1.5 text-sm font-bold ${filtre === f.v ? "bg-nuit text-white" : "bg-white text-nuit"}`}>
              {f.l}
            </Link>
          ))}
        </nav>
        <ul aria-label="Légende" className="flex flex-wrap gap-4 text-sm text-texte">
          <li className="flex items-center gap-2"><i className="h-3.5 w-6 rounded bg-bleu" />Au catalogue</li>
          <li className="flex items-center gap-2"><i className="h-3.5 w-6 rounded border-2 border-dashed border-prune bg-white" />En conception</li>
          <li className="flex items-center gap-2"><i className="h-3.5 w-6 rounded border-2 border-lilas bg-creme" />Idée</li>
          <li className="flex items-center gap-2"><i className="h-3.5 w-6 rounded border-l-4 border-rose bg-white" />Signal de veille</li>
        </ul>
      </div>

      <div className="grid gap-4 xl:grid-cols-4 md:grid-cols-2">
        {colonnes.map((col) => (
          <section key={col.code} aria-labelledby={`fam-${col.code}`} className="flex flex-col rounded-2xl bg-white shadow-sm">
            <header className="rounded-t-2xl px-5 py-4" style={{ background: col.couleur_bandeau, color: col.couleur_titre }}>
              <h2 id={`fam-${col.code}`} className="text-lg font-extrabold uppercase leading-tight">{col.libelle}</h2>
              <p className="mt-1 text-sm opacity-90">
                {col.total.catalogue} au catalogue · {col.total.programme} en conception · {col.total.idee} idée{col.total.idee > 1 ? "s" : ""} · {col.total.veille} {col.total.veille > 1 ? "signaux" : "signal"} de veille
              </p>
            </header>
            <div className="flex flex-1 flex-col gap-4 p-4">
              {col.blocs.map((b) => (
                <div key={b.libelle}>
                  <h3 className="mb-2 border-b border-gris pb-1 text-xs font-extrabold uppercase tracking-wider text-bleu">
                    {b.libelle} <span className="font-normal text-texte">({b.elements.length})</span>
                  </h3>
                  {b.elements.length > 0 && (
                    <ul className="flex flex-col gap-1.5">
                      {b.elements.map((e) => <Puce key={e.cle} e={e} />)}
                    </ul>
                  )}
                  {b.elements.every((e) => e.type === "veille") && (!type || !b.elements.length) && (
                    <p className="mt-1.5 rounded-lg border border-dashed border-framboise px-3 py-2 text-sm text-framboise-fonce">
                      {b.elements.length ? "Aucune offre : signal de veille à exploiter" : "Zone vide : piste à explorer"}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {sansThematique.length > 0 && (
        <section className="mt-6 rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-extrabold text-bleu">À classer ({sansThematique.length})</h2>
          <ul className="grid gap-1.5 md:grid-cols-3">{sansThematique.map((e) => <Puce key={e.cle} e={e} />)}</ul>
        </section>
      )}
    </>
  );
}

function Puce({ e }: { e: ElementCarte }) {
  const style = {
    catalogue: "bg-bleu text-white",
    programme: "border-2 border-dashed border-prune bg-white text-nuit",
    idee: "border-2 border-lilas bg-creme text-nuit",
    veille: "border-l-4 border-rose bg-white text-nuit shadow-sm",
  }[e.type];
  const contenu = (
    <>
      <span className="flex justify-between gap-2 text-[11px] font-extrabold">
        <span>{e.ref ?? (e.type === "idee" ? "IDÉE" : e.type === "veille" ? "VEILLE" : "SANS RÉF.")}</span>
        <span className="font-semibold opacity-80">{e.detail}</span>
      </span>
      <span className="block">{e.titre}</span>
    </>
  );
  // Toute la vignette est cliquable et mène au programme (ou à l'idée, à la note de veille).
  return (
    <li className={`rounded-lg text-sm leading-snug ${style}`}>
      {e.lien ? (
        <Link href={e.lien} className="block rounded-lg px-3 py-1.5 transition hover:opacity-85 hover:ring-2 hover:ring-rose">{contenu}</Link>
      ) : (
        <div className="px-3 py-1.5" title={e.type === "catalogue" ? "Programme pas encore importé dans Forge" : undefined}>{contenu}</div>
      )}
    </li>
  );
}
