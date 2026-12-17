import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/roles";
import { estEquipe } from "@/lib/roles";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { listerElearnings, reglagesElearning } from "@/lib/elearning/donnees";
import { LIBELLES_ETAPE, LIBELLES_FORMAT, moduleVisible } from "@/lib/elearning/regles";
import { Carte, Pastille } from "@/components/ui";
import { BoutonCreerElearning } from "./creer";

/** Sur la page d'une formation : ses modules e-learning et le bouton « Créer l'e-learning ». */
export async function CarteElearning({ supabase, programmeId, role, titre = "E-learning" }: { supabase: SupabaseClient; programmeId: string; role: Role; titre?: string }) {
  if (!moduleVisible(await reglagesElearning(supabase), role)) return null;
  const [modules, d] = await Promise.all([listerElearnings(supabase, programmeId), chargerDeroule(supabase, programmeId)]);
  const sansDeroule = !d || d.origine === "depart";
  return (
    <Carte>
      <h2 className="text-lg font-extrabold text-bleu">{titre}</h2>
      {modules.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {modules.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2">
              <Link href={`/elearning/${m.id}`} className="font-semibold text-bleu underline">{m.format ? LIBELLES_FORMAT[m.format].titre : "Module e-learning"}</Link>
              <Pastille ton="prune">{LIBELLES_ETAPE[m.etape]}</Pastille>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-texte">Décliner cette formation en module e-learning interactif, exportable en SCORM. Le déroulé pédagogique sert de base ; la fiche et le déroulé ne sont pas modifiés.</p>
      )}
      {estEquipe(role) && (
        sansDeroule ? (
          <p className="mt-3 rounded-xl bg-framboise/10 p-3 text-sm">
            <strong className="text-framboise-fonce">Pas encore de vrai déroulé.</strong> L’e-learning part du déroulé pédagogique : lancez d’abord la{" "}
            <Link href={`/programmes/${programmeId}/pipeline`} className="font-semibold text-bleu underline">conception guidée</Link>
            {" "}(ou modifiez le <Link href={`/programmes/${programmeId}/deroule`} className="font-semibold text-bleu underline">déroulé</Link>).
          </p>
        ) : (
          <div className="mt-3"><BoutonCreerElearning programmeId={programmeId} autre={modules.length > 0} /></div>
        )
      )}
    </Carte>
  );
}
