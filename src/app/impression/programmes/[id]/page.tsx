import { notFound, redirect } from "next/navigation";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { FicheCatalogue } from "@/components/fiche-catalogue";
import { FicheProgramme } from "@/components/fiche-programme";

/**
 * Fiche seule, sans habillage : sert à l'impression et à l'export PDF.
 * Par défaut la fiche programme recto-verso ; « ?format=catalogue » donne la page du catalogue.
 */
export default async function PageImpression({ params, searchParams }: PageProps<"/impression/programmes/[id]">) {
  if (!(await profilCourant())) redirect("/connexion");
  const { id } = await params;
  const { format } = await searchParams;
  const p = await chargerFiche(await supabaseServeur(), id);
  if (!p?.fiche) notFound();
  return (
    <main className="impression bg-white">
      {format === "catalogue" ? (
        <FicheCatalogue fiche={p.fiche} reference={p.ref} sousThematique={p.sousThematique} couleurs={p.couleurs} mentions={p.mentions} />
      ) : (
        <FicheProgramme fiche={p.fiche} reference={p.ref} mentions={p.mentions} majLe={p.majLe} />
      )}
    </main>
  );
}
