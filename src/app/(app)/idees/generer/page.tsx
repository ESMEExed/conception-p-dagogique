import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { notesVeilleRecentes } from "@/lib/idees/idees";
import { Carte, EnTete } from "@/components/ui";
import { FormulaireGenerationIdees } from "./formulaire";

export const maxDuration = 300;

export default async function PageGenererIdees({ searchParams }: PageProps<"/idees/generer">) {
  await exigerRole("admin", "concepteur");
  const { veille } = await searchParams;
  const preselection = [veille].flat().filter((v): v is string => Boolean(v));
  const supabase = await supabaseServeur();
  const notes = await notesVeilleRecentes(supabase);
  const iaDisponible = iaConfiguree();
  return (
    <>
      <EnTete
        titre="Générer des idées"
        sousTitre="À partir de vos notes, Claude propose des idées dans le périmètre ESME, les argumente en citant les notes et les note sur les six critères. Les règles d’exclusion sont ensuite appliquées par l’outil."
        actions={<Link href="/idees" className="font-semibold text-bleu underline">Retour aux idées</Link>}
      />
      {!iaDisponible && (
        <Carte className="mb-6 border-l-8 border-framboise">
          <p className="font-semibold">La génération est indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée sur ce serveur.</p>
          <p className="mt-1 text-texte">En attendant, vous pouvez <Link href="/idees/nouvelle" className="font-semibold text-bleu underline">saisir une idée</Link> et la noter vous-même.</p>
        </Carte>
      )}
      <Carte><FormulaireGenerationIdees notes={notes} iaDisponible={iaDisponible} preselection={preselection} /></Carte>
    </>
  );
}
