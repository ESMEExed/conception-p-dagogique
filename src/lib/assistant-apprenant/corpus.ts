import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chargerFiche } from "@/lib/programmes";
import { chargerLivrables } from "@/lib/livrables/livrables";
import { fichiersDeposes } from "@/lib/livrables/fichiers";
import { lireSupport } from "@/lib/livrables/source";
import type { Memo, PartieSupport } from "@/lib/livrables/schemas";
import { assemblerCorpus, texteMemo, texteSupportDepose, texteSupportGenere } from "./regles";

export type CoursCharge = { titre: string; corpus: string; source: string; tronque: boolean };

/**
 * Cours de la formation pour l'assistant des apprenants, dans cet ordre de préférence :
 * support final déposé, support rédigé dans Forge (prêt), sinon dernier support déposé lisible.
 * La fiche mémo (si prête) et les objectifs de la fiche s'ajoutent. Null : aucun cours.
 */
export async function chargerCoursAssistant(supabase: SupabaseClient, programmeId: string): Promise<CoursCharge | { erreur: string }> {
  const f = await chargerFiche(supabase, programmeId);
  if (!f) return { erreur: "Formation introuvable." };
  const titre = f.fiche?.titre ?? "Formation";
  const [livrables, deposes] = await Promise.all([chargerLivrables(supabase, programmeId), fichiersDeposes(supabase, programmeId, "support")]);

  let support = "";
  let source = "";
  const lireDepose = async (id: string, nom: string) => {
    const { data: ligne } = await supabase.from("programme_fichiers").select("chemin").eq("id", id).maybeSingle();
    if (!ligne) return false;
    const { data: blob } = await supabase.storage.from("livrables").download(ligne.chemin);
    if (!blob) return false;
    try {
      const { diapos } = await lireSupport(nom, new Uint8Array(await blob.arrayBuffer()));
      support = texteSupportDepose(nom, diapos);
      return true;
    } catch {
      return false;
    }
  };

  const final = deposes.find((d) => d.final);
  const genere = livrables.support?.statut === "pret" ? (livrables.support.parties as PartieSupport[]) : [];
  if (final && (await lireDepose(final.id, final.nom))) source = `Support final déposé : ${final.nom}`;
  else if (genere.length) {
    support = texteSupportGenere(genere);
    source = `Support de cours rédigé dans Forge (${genere.length} module${genere.length > 1 ? "s" : ""})`;
  } else {
    for (const d of deposes) {
      if (await lireDepose(d.id, d.nom)) {
        source = `Support déposé : ${d.nom}`;
        break;
      }
    }
  }
  if (!support) {
    return { erreur: "Aucun cours lisible pour cette formation : générez le support de cours ou déposez-le (PowerPoint, PDF, Word ou texte) dans cette rubrique." };
  }

  const memo = livrables.memo?.statut === "pret" && livrables.memo.parties[0] ? texteMemo(livrables.memo.parties[0] as Memo) : "";
  if (memo) source += " + fiche mémo";
  const { corpus, tronque } = assemblerCorpus({
    titre,
    ref: f.ref,
    objectifGeneral: f.fiche?.objectif_general ?? "",
    objectifs: f.fiche?.objectifs ?? [],
    support,
    memo,
  });
  return { titre, corpus, source, tronque };
}
