import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { peutEditer } from "@/lib/edition";
import { FicheSchema, SECTIONS } from "@/lib/fiche/schema";
import { libelleDuree } from "@/lib/fiche/regles";
import { LIBELLES_SECTIONS, versTexte } from "@/lib/fiche/texte";
import { Carte, EnTete } from "@/components/ui";
import { Differences } from "@/components/differences";
import { BoutonRestaurer } from "./restaurer";

const date = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(iso));

const enTeteTexte = (f: { titre: string; duree_jours: number; modalite: string; catalogue: string; dispositifs: string[] }) =>
  `${f.titre}\nDurée : ${libelleDuree(f.duree_jours)}\nModalité : ${f.modalite}\nCatalogue : ${f.catalogue}\nDispositifs : ${f.dispositifs.join(", ")}`;

export default async function PageVersions({ params, searchParams }: PageProps<"/programmes/[id]/versions">) {
  await exigerRole();
  const { id } = await params;
  const { comparer } = await searchParams;
  const supabase = await supabaseServeur();
  const p = await chargerFiche(supabase, id);
  if (!p?.fiche) notFound();

  const [{ data: versions }, editable] = await Promise.all([
    supabase
      .from("versions")
      .select("numero, motif, created_at, snapshot, profils(nom)")
      .eq("programme_id", id)
      .order("numero", { ascending: false }),
    peutEditer(supabase, id),
  ]);

  const numero = Number(comparer);
  const choisie = versions?.find((v) => v.numero === numero);
  const ancienne = choisie ? FicheSchema.safeParse(choisie.snapshot) : null;

  return (
    <>
      <EnTete
        titre={`Versions de ${p.ref ?? "ce programme"}`}
        sousTitre="L’historique est immuable : restaurer une version en crée une nouvelle."
        actions={
          <div className="flex gap-3 text-sm font-semibold">
            <Link href={`/programmes/${id}`} className="text-bleu underline">Voir la fiche</Link>
            <Link href={`/programmes/${id}/editer`} className="text-bleu underline">Modifier rubrique par rubrique</Link>
          </div>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <Carte className="p-0">
          <ol className="divide-y divide-gris" data-testid="liste-versions">
            {versions?.map((v) => (
              <li key={v.numero}>
                <Link
                  href={v.numero === p.versionCourante ? `/programmes/${id}/versions` : `/programmes/${id}/versions?comparer=${v.numero}`}
                  className={`block px-5 py-3 hover:bg-creme ${v.numero === numero ? "bg-rose/40" : ""}`}
                >
                  <p className="font-extrabold text-bleu">
                    Version {v.numero} {v.numero === p.versionCourante && <span className="text-sm font-semibold text-framboise-fonce">· actuelle</span>}
                  </p>
                  <p className="text-sm">{v.motif || "Sans motif"}</p>
                  <p className="text-xs text-texte">{date(v.created_at)} · {(v.profils as unknown as { nom: string } | null)?.nom || "Système"}</p>
                </Link>
              </li>
            ))}
          </ol>
        </Carte>

        <div className="space-y-4">
          {!choisie && <Carte><p>Choisissez une version antérieure pour la comparer à la version actuelle (v{p.versionCourante}).</p></Carte>}
          {choisie && ancienne && !ancienne.success && <Carte><p>Cette version est illisible.</p></Carte>}
          {choisie && ancienne?.success && (
            <>
              <Carte className="flex flex-wrap items-center justify-between gap-3">
                <p><strong>Version {numero}</strong> → <strong>version actuelle {p.versionCourante}</strong> : ajouts en bleu, retraits barrés.</p>
                {editable && <BoutonRestaurer programmeId={id} numero={numero} />}
              </Carte>
              <Carte>
                <h2 className="mb-2 font-extrabold text-bleu">En-tête</h2>
                <Differences avant={enTeteTexte(ancienne.data)} apres={enTeteTexte(p.fiche)} />
              </Carte>
              {SECTIONS.map((type) => {
                const avant = versTexte(type, ancienne.data[type]);
                const apres = versTexte(type, p.fiche![type]);
                if (avant === apres) return null;
                return (
                  <Carte key={type}>
                    <h2 className="mb-2 font-extrabold text-bleu">{LIBELLES_SECTIONS[type]}</h2>
                    <Differences avant={avant} apres={apres} />
                  </Carte>
                );
              })}
            </>
          )}
        </div>
      </div>
    </>
  );
}
