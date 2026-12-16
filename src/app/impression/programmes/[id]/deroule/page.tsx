import { notFound, redirect } from "next/navigation";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { heuresDe } from "@/lib/fiche/regles";
import { derouleDeReference } from "@/lib/livrables/livrables";
import { DerouleEsme } from "@/components/documents/deroule-esme";

/** Déroulé pédagogique seul, au graphisme ESME (A4 paysage) : aperçu et export PDF. */
export default async function PageImpressionDeroule({ params }: PageProps<"/impression/programmes/[id]/deroule">) {
  if (!(await profilCourant())) redirect("/connexion");
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [p, ref] = await Promise.all([chargerFiche(supabase, id), derouleDeReference(supabase, id)]);
  if (!p?.fiche || !ref) notFound();
  return (
    <main className="bg-white">
      <DerouleEsme
        deroule={ref.deroule}
        titre={p.fiche.titre}
        reference={p.ref}
        modalite={p.fiche.modalite}
        dureeJours={p.fiche.duree_jours}
        heures={heuresDe(p.fiche.duree_jours)}
        mentions={p.mentions}
      />
    </main>
  );
}
