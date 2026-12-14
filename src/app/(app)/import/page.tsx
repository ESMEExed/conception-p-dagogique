import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { FormulaireDepot } from "./depot";

const TYPES: Record<string, string> = { xlsx: "Excel", csv: "CSV", docx: "Word", pdf: "PDF" };

export default async function PageImport() {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const { data: imports } = await supabase
    .from("imports")
    .select("id, fichier, type, statut, nb_lignes, created_at, profils(nom)")
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <>
      <EnTete titre="Import" sousTitre="Tableaux produits dans Claude, programmes existants en Word ou PDF : tout devient fiche ESME." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Carte>
          <h2 className="mb-4 text-xl font-extrabold text-nuit">Déposer un fichier</h2>
          <FormulaireDepot />
        </Carte>
        <Carte className="bg-creme">
          <h2 className="mb-3 text-xl font-extrabold text-nuit">Comment ça marche</h2>
          <ol className="list-decimal space-y-2 pl-5 text-texte">
            <li><strong>Excel / CSV</strong> : la ligne d’en-têtes est détectée sous les titres de feuille ; vous choisissez la feuille et associez chaque colonne à un champ de la fiche.</li>
            <li><strong>Word / PDF</strong> : les rubriques d’une fiche (Objectifs pédagogiques, Prérequis, Programme, Les +…) sont reconnues ; un catalogue PDF donne une fiche par page.</li>
            <li>L’aperçu signale les doublons, les lignes sans titre et les sections à compléter. Rien n’est créé avant votre validation.</li>
            <li>Les programmes sont créés en brouillon, au format catalogue, avec leur référence (ou la suivante libre de la thématique).</li>
          </ol>
        </Carte>
      </div>

      <Carte className="mt-6 p-0">
        <h2 className="px-5 pt-5 text-xl font-extrabold text-nuit">Imports récents</h2>
        <table className="mt-3 w-full text-left">
          <thead className="bg-rose/60 text-sm">
            <tr><th className="px-5 py-3">Fichier</th><th>Type</th><th>Lignes lues</th><th>Par</th><th>Date</th><th className="pr-5">État</th></tr>
          </thead>
          <tbody className="divide-y divide-gris">
            {imports?.map((i) => (
              <tr key={i.id}>
                <td className="px-5 py-3"><Link href={`/import/${i.id}`} className="font-semibold text-nuit hover:text-bleu hover:underline">{i.fichier}</Link></td>
                <td>{TYPES[i.type] ?? i.type}</td>
                <td>{i.nb_lignes}</td>
                <td>{(i.profils as unknown as { nom: string } | null)?.nom ?? "—"}</td>
                <td>{new Date(i.created_at).toLocaleDateString("fr-FR")}</td>
                <td className="pr-5"><Pastille ton={i.statut === "importe" ? "bleu" : "gris"}>{i.statut === "importe" ? "Importé" : "À valider"}</Pastille></td>
              </tr>
            ))}
            {!imports?.length && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-texte">Aucun import pour l’instant.</td></tr>
            )}
          </tbody>
        </table>
      </Carte>
    </>
  );
}
