import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { Carte, EnTete, LIBELLES_STATUTS, Pastille } from "@/components/ui";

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

  return (
    <>
      <EnTete
        titre={`Bonjour ${profil.nom.split(" ")[0]}`}
        sousTitre={profil.role === "formateur"
          ? "Retrouvez ici les programmes qui vous sont attribués."
          : "De la veille à la fiche catalogue : l’état de l’atelier."}
      />
      {refus && (
        <p role="alert" className="mb-6 rounded-xl bg-rose/50 p-4">Cette page est réservée à un autre rôle.</p>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        {parStatut.map(({ statut, n }) => (
          <Carte key={statut}>
            <p className="text-4xl font-extrabold text-bleu">{n}</p>
            <p className="text-texte">{LIBELLES_STATUTS[statut]}</p>
          </Carte>
        ))}
      </div>

      {profil.role !== "formateur" && (
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Carte><p className="text-4xl font-extrabold text-prune">{notes.count ?? 0}</p><p className="text-texte">Notes de veille</p></Carte>
          <Carte><p className="text-4xl font-extrabold text-prune">{idees.count ?? 0}</p><p className="text-texte">Idées de formation</p></Carte>
        </div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Carte>
          <h2 className="mb-4 text-xl font-extrabold">{profil.role === "formateur" ? "Mes programmes" : "Derniers programmes modifiés"}</h2>
          {programmes?.length ? (
            <ul className="divide-y divide-gris">
              {programmes.slice(0, 8).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                  <span><span className="mr-3 font-bold text-bleu">{p.ref ?? "—"}</span>{p.titre}</span>
                  <Pastille ton={p.statut === "publie" ? "bleu" : "gris"}>{LIBELLES_STATUTS[p.statut]}</Pastille>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-texte">
              Aucun programme pour l’instant.
              {estEquipe(profil.role) && " La génération de programmes arrive à l’étape 2."}
            </p>
          )}
          <Link href="/programmes" className="mt-4 inline-block font-bold text-bleu underline-offset-4 hover:underline">Tous les programmes ›</Link>
        </Carte>
        <Carte className="bg-bleu text-white">
          <h2 className="text-xl font-extrabold">Nos 6 enjeux prioritaires</h2>
          <ul className="mt-4 space-y-2">
            {ENJEUX.map((e) => <li key={e} className="flex gap-2"><span className="font-extrabold text-framboise">›</span>{e}</li>)}
          </ul>
          <p className="mt-6 text-sm text-gris">Maîtrise · Terrain · Opérationnalité</p>
        </Carte>
      </div>
    </>
  );
}
