import { notFound, redirect } from "next/navigation";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { FicheCatalogue } from "@/components/fiche-catalogue";

/** Fiche seule, sans habillage : sert à l'impression et à l'export PDF. */
export default async function PageImpression({ params }: PageProps<"/impression/programmes/[id]">) {
  if (!(await profilCourant())) redirect("/connexion");
  const { id } = await params;
  const p = await chargerFiche(await supabaseServeur(), id);
  if (!p?.fiche) notFound();
  return (
    <main className="impression bg-white">
      <FicheCatalogue fiche={p.fiche} reference={p.ref} sousThematique={p.sousThematique} couleurs={p.couleurs} mentions={p.mentions} />
    </main>
  );
}
