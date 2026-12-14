import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte, EnTete } from "@/components/ui";
import { FormulaireNote } from "./formulaire";

export default async function PageNouvelleNote() {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { data: thematiques } = await supabase.from("thematiques").select("code, libelle").order("code");
  return (
    <>
      <EnTete
        titre="Saisir une note de veille"
        sousTitre="Pour une information repérée hors recherche automatique (salon, newsletter, échange avec un OPCO). Chaque fait doit citer sa source."
        actions={<Link href="/veille" className="font-semibold text-bleu underline">Retour à la veille</Link>}
      />
      <Carte><FormulaireNote thematiques={thematiques ?? []} /></Carte>
    </>
  );
}
