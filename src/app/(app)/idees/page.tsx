import { exigerRole } from "@/lib/auth";
import { EnTete, ModuleAVenir } from "@/components/ui";

export default async function PageIdees() {
  await exigerRole("admin", "concepteur", "lecteur");
  return (
    <>
      <EnTete titre="Idées de formation" sousTitre="Des pistes notées sur 100, justifiées et reliées à la veille." />
      <ModuleAVenir etape={5} description="Génération d’idées à partir de notes de veille ou d’une idée libre."
        points={["Catalogue socle ou niche, enjeu, secteur, public, dispositifs, durée", "Note de pertinence détaillée sur 6 critères pondérés",
          "3 à 5 arguments sourcés, risques et points de vigilance", "Bouton « Développer en programme »"]} />
    </>
  );
}
