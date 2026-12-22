import { exigerRole } from "@/lib/auth";
import { estEquipe } from "@/lib/roles";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte } from "@/components/ui";
import { lienAssistantValable } from "@/lib/assistant-apprenant/regles";
import { CreerLienAssistant, RevoquerLienAssistant } from "./assistant-apprenants-boutons";

type Lien = { id: string; source: string; expire_le: string; revoque: boolean; questions_total: number; created_at: string };

const date = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Liens d'assistant donnés aux apprenants après la formation (équipe seulement). */
export async function AssistantApprenants({ id }: { id: string }) {
  const profil = await exigerRole();
  if (!estEquipe(profil.role)) return null;
  const supabase = await supabaseServeur();
  const { data } = await supabase
    .from("assistants_apprenants")
    .select("id, source, expire_le, revoque, questions_total, created_at")
    .eq("programme_id", id)
    .order("created_at", { ascending: false });
  const liens = (data ?? []) as Lien[];
  // eslint-disable-next-line react-hooks/purity -- instant de rendu côté serveur
  const maintenant = Date.now();
  return (
    <Carte>
      <h2 className="text-lg font-extrabold text-bleu">Assistant des apprenants</h2>
      <p className="mt-1 text-sm text-texte">
        Un lien à donner aux participants après la formation : ils posent leurs questions à un assistant qui répond <strong>uniquement à partir de ce cours</strong> (support, notes, fiche mémo, objectifs), sans compte. Le cours est figé à la création du lien : après une mise à jour du support, créez un nouveau lien.
        Aucune question n’est enregistrée ; seul leur nombre est compté (150 par jour et par lien au plus).
      </p>
      <div className="mt-4"><CreerLienAssistant id={id} /></div>
      {liens.length > 0 && (
        <ul className="mt-5 divide-y divide-gris/60 text-sm">
          {liens.map((l) => {
            const actif = lienAssistantValable(l, maintenant);
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${actif ? "bg-bleu/10 text-bleu" : "bg-gris/60 text-texte"}`}>
                  {l.revoque ? "Révoqué" : actif ? "Actif" : "Expiré"}
                </span>
                <span className="min-w-0 flex-1">
                  Créé le {date(l.created_at)} · {actif ? `jusqu’au ${date(l.expire_le)}` : `fin le ${date(l.expire_le)}`} · {l.questions_total} question{l.questions_total > 1 ? "s" : ""}
                  <span className="block text-xs text-texte">{l.source}</span>
                </span>
                {actif && <RevoquerLienAssistant id={id} lienId={l.id} />}
              </li>
            );
          })}
        </ul>
      )}
    </Carte>
  );
}
