import { exigerRole } from "@/lib/auth";
import { EnTete, ModuleAVenir } from "@/components/ui";

export default async function PageImport() {
  await exigerRole("admin", "concepteur");
  return (
    <>
      <EnTete titre="Import" sousTitre="Tableaux produits dans Claude, programmes existants : tout devient fiche ESME." />
      <ModuleAVenir etape={4} description="Import de fichiers Excel, CSV, Word et PDF."
        points={["Détection automatique des colonnes et écran de correspondance", "Aperçu avant import",
          "« Développer en programme » à l’unité ou en lot", "Réécriture au format ESME des programmes existants"]} />
    </>
  );
}
