import { OngletsFormation } from "@/components/formation/onglets";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";

/** Toutes les pages d'une formation partagent ses rubriques. */
export default async function LayoutFormation({ children, params }: LayoutProps<"/programmes/[id]">) {
  const { id } = await params;
  const profil = await profilCourant();
  const elearning = profil ? moduleVisible(await reglagesElearning(await supabaseServeur()), profil.role) : false;
  return (
    <>
      <OngletsFormation id={id} elearning={elearning} />
      {children}
    </>
  );
}
