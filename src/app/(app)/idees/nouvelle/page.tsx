import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { criteres, notesVeilleRecentes } from "@/lib/idees/idees";
import { Carte, EnTete } from "@/components/ui";
import { enregistrerIdee } from "../actions";
import { FormulaireIdee } from "../formulaire-idee";

export default async function PageNouvelleIdee() {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const [crit, { data: thematiques }, notes] = await Promise.all([
    criteres(supabase),
    supabase.from("thematiques").select("code, libelle").order("ordre"),
    notesVeilleRecentes(supabase),
  ]);
  return (
    <>
      <EnTete
        titre="Nouvelle idée"
        sousTitre="Saisie libre : décrivez l’idée, argumentez-la et notez-la sur les six critères pondérés."
        actions={<Link href="/idees" className="font-semibold text-bleu underline">Retour aux idées</Link>}
      />
      <Carte>
        <FormulaireIdee action={enregistrerIdee.bind(null, null)} criteres={crit} thematiques={thematiques ?? []} notes={notes} libelleBouton="Enregistrer l’idée" />
      </Carte>
    </>
  );
}
