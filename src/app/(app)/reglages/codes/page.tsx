import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte, EnTete, LIBELLES_STATUTS } from "@/components/ui";
import { formationsACoder, registreCodes } from "@/lib/codes-esme";
import { CodesTableau, FormationsACoder } from "./formulaires";

export default async function PageCodesEsme() {
  await exigerRole("admin", "concepteur");
  const supabase = await supabaseServeur();
  const [candidats, registre] = await Promise.all([formationsACoder(supabase), registreCodes(supabase)]);
  return (
    <>
      <EnTete
        titre="Codification ESME"
        sousTitre="Process d’enregistrement des formations spécifiques Inter et Intra : code de base + X + numéro d’ordre (IA 100X2), séquentiel par code de base, jamais réutilisé. Les formations publiées gardent leur référence."
        actions={<Link href="/programmes" className="font-semibold text-bleu underline">Retour aux formations</Link>}
      />
      <div className="space-y-6">
        <Carte>
          <h2 className="mb-1 text-lg font-extrabold text-bleu">Formations en conception sans code ESME</h2>
          <p className="mb-4 text-sm text-texte">
            Formations non publiées dont la réf. n’est ni un code ESME, ni celle d’une formation du catalogue reprise telle quelle. Le code de base proposé est la formation du catalogue la plus proche par l’intitulé : remplacez-le par celui de la demande s’il y en a un. L’ancienne réf. reste visible dans le journal.
          </p>
          <FormationsACoder candidats={candidats} />
        </Carte>
        <Carte>
          <h2 className="mb-1 text-lg font-extrabold text-bleu">Codes déjà pris dans le Tableau de suivi des références</h2>
          <p className="mb-4 text-sm text-texte">
            Forge ne lit pas le Tableau de suivi. Notez ici les codes qui y sont déjà attribués (IA 100X21…) : Forge ne les attribuera jamais et numérotera après le plus grand.
          </p>
          <CodesTableau />
        </Carte>
        <Carte>
          <h2 className="mb-3 text-lg font-extrabold text-bleu">Registre des codes ({registre.length})</h2>
          {!registre.length ? <p className="text-sm">Aucun code attribué pour l’instant.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="registre-codes">
                <thead className="entete-tableau text-left">
                  <tr><th className="p-2">Code</th><th className="p-2">Formation</th><th className="p-2">Origine</th><th className="p-2">Attribué le</th><th className="p-2">Observation</th></tr>
                </thead>
                <tbody>
                  {registre.map((c) => (
                    <tr key={c.code} className="border-t border-gris">
                      <td className="p-2 font-mono font-bold">{c.code}</td>
                      <td className="p-2">{c.programme ? <Link href={`/programmes/${c.programme.id}`} className="text-bleu underline">{c.programme.titre}</Link> : <span className="text-texte">—</span>}{c.programme && <span className="text-texte"> · {LIBELLES_STATUTS[c.programme.statut] ?? c.programme.statut}</span>}</td>
                      <td className="p-2">{c.source === "tableau" ? "Tableau de suivi" : "Forge"}</td>
                      <td className="p-2">{new Date(c.attribue_le).toLocaleDateString("fr-FR")}</td>
                      <td className="p-2">{c.observation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Carte>
      </div>
    </>
  );
}
