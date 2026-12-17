import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { iaConfiguree } from "@/lib/ia/client";
import { chargerIdee } from "@/lib/idees/idees";
import { Carte, EnTete } from "@/components/ui";
import { FormulaireGeneration } from "./formulaire";

// La conception d'une fiche complète peut prendre plusieurs minutes.
export const maxDuration = 300;

export default async function PageNouveauProgramme({ searchParams }: PageProps<"/programmes/nouveau">) {
  await exigerRole("admin", "concepteur");
  const { idee: ideeId } = await searchParams;
  const supabase = await supabaseServeur();
  const [{ data: thematiques }, { data: catalogue }] = await Promise.all([
    supabase.from("thematiques").select("code, libelle, famille").order("ordre"),
    supabase.from("catalogue_existant").select("ref, titre").order("ref"),
  ]);
  const iaDisponible = iaConfiguree();
  // « Développer en programme » depuis une idée : l'idée et ses choix préremplissent la demande
  const idee = typeof ideeId === "string" ? await chargerIdee(supabase, ideeId) : null;
  const depart = idee && idee.statut !== "rejetee"
    ? {
        idee_id: idee.id,
        idee: [idee.titre, idee.description, idee.arguments.length ? `Arguments : ${idee.arguments.map((a) => a.texte).join(" ; ")}` : ""].filter(Boolean).join("\n\n"),
        thematique: idee.thematique ?? "",
        catalogue: idee.catalogue,
        public: idee.public_cible,
      }
    : undefined;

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
        <FormulaireGeneration thematiques={thematiques ?? []} iaDisponible={iaDisponible} depart={depart} catalogue={catalogue ?? []} />
      </Carte>
    </>
  );
}
