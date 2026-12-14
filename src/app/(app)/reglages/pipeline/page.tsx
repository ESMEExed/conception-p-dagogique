import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { modeles } from "@/lib/programmes";
import { ETAPES } from "@/lib/pipeline/etapes";
import { consignes } from "@/lib/pipeline/pipeline";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { FormulaireConsigne } from "./formulaire-consigne";

const TYPES = { texte: "Analyse", deroule: "Déroulé", quiz_positionnement: "Quiz", quiz_acquis: "Quiz" } as const;

export default async function PageConsignesPipeline() {
  await exigerRole("admin");
  const supabase = await supabaseServeur();
  const [cons, m] = await Promise.all([consignes(supabase), modeles(supabase)]);
  const brouillons = [...cons.values()].filter((c) => !c.definitif).length;
  return (
    <>
      <EnTete
        titre="Consignes du pipeline"
        sousTitre="Les 16 étapes PROMPT4 → PROMPT19 appliquées à chaque programme. L’ordre et le format de sortie sont fixes ; la consigne et le modèle sont modifiables."
        actions={<Link href="/reglages" className="rounded-full border-2 border-bleu px-5 py-2 font-bold text-bleu">Retour aux réglages</Link>}
      />
      <Carte className="mb-6 border-l-8 border-framboise">
        <p>
          <strong>{brouillons} consigne(s) sur {ETAPES.length}</strong> sont des brouillons rédigés en attendant les textes PROMPT4 à PROMPT19.
          Collez chaque texte à la place du brouillon puis cochez « Texte définitif ». Les sorties attendues (analyse, déroulé, quiz) et les contrôles automatiques restent les mêmes.
        </p>
      </Carte>
      <div className="space-y-4">
        {ETAPES.map((e) => {
          const c = cons.get(e.code)!;
          return (
            <Carte key={e.code}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-texte">{e.code}</span>
                <h2 className="text-lg font-extrabold text-nuit">{e.titre}</h2>
                <span className="text-sm text-texte">· {e.cadre}</span>
                <Pastille ton="gris">{TYPES[e.type_sortie]}</Pastille>
                {c.definitif ? <Pastille ton="bleu">Définitive</Pastille> : <Pastille ton="framboise">Brouillon</Pastille>}
                {c.modifie_le && <span className="text-xs text-texte">modifiée le {new Date(c.modifie_le).toLocaleDateString("fr-FR")}</span>}
              </div>
              <FormulaireConsigne code={e.code} titre={e.titre} texte={c.texte} usage={c.usage} definitif={c.definitif} personnalisee={c.personnalisee} modeles={m} />
            </Carte>
          );
        })}
      </div>
    </>
  );
}
