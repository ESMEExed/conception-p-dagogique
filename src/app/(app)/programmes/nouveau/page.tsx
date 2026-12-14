import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { Carte, EnTete } from "@/components/ui";
import { FormulaireGeneration } from "./formulaire";

// La conception d'une fiche complète peut prendre plusieurs minutes.
export const maxDuration = 300;

export default async function PageNouveauProgramme() {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { data: thematiques } = await supabase.from("thematiques").select("code, libelle, famille").order("ordre");
  const iaDisponible = iaConfiguree();

  return (
    <>
      <EnTete
        titre="Nouveau programme"
        sousTitre="À partir d’une idée libre, Claude conçoit une fiche complète au format du catalogue, ancrée dans la signature pédagogique et vérifiée selon les règles ESME."
        actions={<Link href="/programmes" className="font-semibold text-bleu underline">Retour aux programmes</Link>}
      />
      {!iaDisponible && (
        <Carte className="mb-6 border-l-8 border-framboise">
          <p className="font-semibold">La génération est indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur.</p>
        </Carte>
      )}
      <Carte>
        <FormulaireGeneration thematiques={thematiques ?? []} iaDisponible={iaDisponible} />
      </Carte>
    </>
  );
}
