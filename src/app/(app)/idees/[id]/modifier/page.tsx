import Link from "next/link";
import { notFound } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerIdee, criteres, notesVeilleRecentes } from "@/lib/idees/idees";
import { Carte, EnTete } from "@/components/ui";
import { enregistrerIdee } from "../../actions";
import { FormulaireIdee } from "../../formulaire-idee";

export default async function PageModifierIdee({ params }: PageProps<"/idees/[id]/modifier">) {
  await exigerRole("admin", "concepteur");
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [idee, crit, { data: thematiques }, notes] = await Promise.all([
    chargerIdee(supabase, id),
    criteres(supabase),
    supabase.from("thematiques").select("code, libelle").order("ordre"),
    notesVeilleRecentes(supabase),
  ]);
  if (!idee) notFound();
  // Les notes déjà liées restent proposées même si elles sont anciennes
  const toutes = [...notes, ...idee.notes.filter((n) => !notes.some((m) => m.id === n.id))];
  return (
    <>
      <EnTete
        titre="Modifier l’idée"
        sousTitre={idee.titre}
        actions={<Link href={`/idees/${id}`} className="font-semibold text-bleu underline">Annuler</Link>}
      />
      <Carte>
        <FormulaireIdee
          action={enregistrerIdee.bind(null, id)}
          criteres={crit}
          thematiques={thematiques ?? []}
          notes={toutes}
          valeurs={{ ...idee, plateau: idee.alerte_plateau }}
          libelleBouton="Enregistrer les modifications"
        />
      </Carte>
    </>
  );
}
