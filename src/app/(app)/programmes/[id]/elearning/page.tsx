import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";
import { EnTete } from "@/components/ui";
import { CarteElearning } from "@/components/elearning/carte-formation";

/** Rubrique « E-learning » d'une formation : ses modules et le bouton de création. */
export default async function PageElearningFormation({ params }: PageProps<"/programmes/[id]/elearning">) {
  const profil = await exigerRole();
  const { id } = await params;
  const supabase = await supabaseServeur();
  if (!moduleVisible(await reglagesElearning(supabase), profil.role)) notFound();
  const p = await chargerFiche(supabase, id);
  if (!p) notFound();
  return (
    <>
      <EnTete titre="E-learning" sousTitre={`${p.ref ? `${p.ref} · ` : ""}${p.fiche?.titre ?? "Programme"}`} />
      <div className="max-w-3xl">
        <CarteElearning supabase={supabase} programmeId={id} role={profil.role} titre="Modules e-learning de cette formation" />
      </div>
    </>
  );
}
