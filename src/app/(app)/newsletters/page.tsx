import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { estEquipe } from "@/lib/roles";
import { iaConfiguree } from "@/lib/ia/client";
import { listeNewsletters } from "@/lib/newsletter/newsletter";
import { periodeTrimestre } from "@/lib/newsletter/regles";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { FormulaireGeneration } from "./formulaires";

// La rédaction (server action) peut durer plusieurs minutes.
export const maxDuration = 300;

const jour = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default async function PageNewsletters() {
  const profil = await exigerRole();
  const supabase = await supabaseServeur();
  const equipe = estEquipe(profil.role);
  const [numeros, { data: mesReponses }] = await Promise.all([
    listeNewsletters(supabase),
    supabase.from("newsletter_reponses").select("newsletter_id, score, total").eq("profil_id", profil.id),
  ]);
  const reponse = new Map((mesReponses ?? []).map((r) => [r.newsletter_id, r]));
  const p = periodeTrimestre(new Date());

  return (
    <>
      <EnTete
        titre="Newsletter des formateurs"
        sousTitre="Chaque trimestre, l’essentiel de la veille pour les formateurs, suivi d’un quiz obligatoire."
      />
      {equipe && (
        <Carte className="mb-6">
          <h2 className="mb-2 text-lg font-extrabold text-bleu">Nouveau numéro</h2>
          <p className="mb-3 text-sm text-texte">
            L’IA rédige un brouillon à partir des notes de veille sourcées de la période, avec un quiz de 5 à 10 questions.
            Vous le relisez, le modifiez si besoin, puis le publiez : il devient alors visible des formateurs.
          </p>
          <FormulaireGeneration debut={p.debut} fin={p.fin} iaDisponible={iaConfiguree()} />
        </Carte>
      )}
      {numeros.length === 0 ? (
        <Carte><p className="text-texte">Aucun numéro {equipe ? "pour l’instant." : "publié pour l’instant."}</p></Carte>
      ) : (
        <ul className="space-y-3">
          {numeros.map((n) => {
            const r = reponse.get(n.id);
            return (
              <li key={n.id}>
                <Carte className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <Link href={`/newsletters/${n.id}`} className="text-lg font-extrabold text-bleu underline-offset-4 hover:underline">{n.titre}</Link>
                    <p className="text-sm text-texte">Veille du {jour(n.periode_debut)} au {jour(n.periode_fin)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {n.statut === "brouillon" ? <Pastille ton="gris">Brouillon</Pastille> : <Pastille>Publiée</Pastille>}
                    {n.statut === "publiee" && (r
                      ? <Pastille ton="prune">Quiz : {r.score}/{r.total}</Pastille>
                      : <Pastille ton="framboise">Quiz à faire</Pastille>)}
                  </div>
                </Carte>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
