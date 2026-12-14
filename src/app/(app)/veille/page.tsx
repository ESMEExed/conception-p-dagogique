import { exigerRole } from "@/lib/auth";
import { EnTete, ModuleAVenir } from "@/components/ui";

export default async function PageVeille() {
  await exigerRole("admin", "concepteur", "lecteur");
  return (
    <>
      <EnTete titre="Veille" sousTitre="Sectorielle, réglementaire, pédagogique et métiers : des notes sourcées pour nourrir l’idéation." />
      <ModuleAVenir etape={6} description="Notes de veille produites par recherche web, chaque fait accompagné de son URL."
        points={["4 flux : sectorielle, réglementaire, pédagogique, métiers", "Résumé IA, tags enjeu / secteur / métier / dispositif",
          "Lancement manuel et planification hebdomadaire", "Aucune source trouvée : la note le dit, rien n’est inventé"]} />
    </>
  );
}
