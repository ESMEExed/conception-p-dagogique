import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "@/lib/roles";
import { estEquipe } from "@/lib/roles";
import { chargerDeroule } from "@/lib/deroule/deroule";
import { listerElearnings, reglagesElearning } from "@/lib/elearning/donnees";
import { LIBELLES_ETAPE, LIBELLES_FORMAT, moduleVisible } from "@/lib/elearning/regles";
import { Carte, Pastille } from "@/components/ui";
import { BoutonCreerElearning } from "./creer";
import { CreerElearningSimple } from "./creer-simple";
import { fichiersDeposes } from "@/lib/livrables/fichiers";
import { extensionSource } from "@/lib/livrables/source";

/** Sur la page d'une formation : ses modules e-learning et le bouton « Créer l'e-learning ». */
export async function CarteElearning({ supabase, programmeId, role, titre = "E-learning" }: { supabase: SupabaseClient; programmeId: string; role: Role; titre?: string }) {
  if (!moduleVisible(await reglagesElearning(supabase), role)) return null;
  const [modules, d, fichiers] = await Promise.all([
    listerElearnings(supabase, programmeId), chargerDeroule(supabase, programmeId), fichiersDeposes(supabase, programmeId, "support"),
  ]);
  const supports = fichiers.filter((f) => extensionSource(f.nom)).map((f) => ({ id: f.id, nom: f.nom }));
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
        <p className="mt-2 text-sm text-texte">Décliner cette formation en module e-learning interactif, exportable en SCORM. Le support de cours ou le déroulé sert de base ; la fiche, le déroulé et le support ne sont pas modifiés.</p>
      )}
      {estEquipe(role) && (
        <>
          <CreerElearningSimple programmeId={programmeId} supports={supports} deroulePret={!sansDeroule} />
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer font-semibold text-bleu">Mode avancé (cadrage, transposition, storyboard)</summary>
            {sansDeroule ? (
              <p className="mt-2 rounded-xl bg-framboise/10 p-3">
                <strong className="text-framboise-fonce">Pas encore de vrai déroulé.</strong> Le mode avancé part du déroulé pédagogique : lancez d’abord la{" "}
                <Link href={`/programmes/${programmeId}/pipeline`} className="font-semibold text-bleu underline">conception guidée</Link>
                {" "}(ou détaillez le <Link href={`/programmes/${programmeId}/deroule`} className="font-semibold text-bleu underline">déroulé</Link>).
              </p>
            ) : (
              <div className="mt-2"><BoutonCreerElearning programmeId={programmeId} autre={modules.length > 0} /></div>
            )}
          </details>
        </>
      )}
    </Carte>
  );
}
