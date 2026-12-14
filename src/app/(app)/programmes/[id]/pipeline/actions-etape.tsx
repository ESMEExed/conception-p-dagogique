"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import type { SortieTexte } from "@/lib/pipeline/schemas";
import { corrigerEtape, garderEtape, lancerEtape, type ResultatAction } from "./actions";

const boutonPlein = "rounded-full bg-bleu px-5 py-2 font-bold text-white hover:bg-nuit disabled:opacity-50";
const boutonContour = "rounded-full border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-50";

function Retour({ r }: { r: ResultatAction | null }) {
  if (!r) return null;
  if (r.erreur) return <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{r.erreur}</p>;
  if (r.ok) {
    const suite = r.invalidees ? ` ${r.invalidees} étape(s) suivante(s) à relancer.` : "";
    return <p role="status" className="font-semibold text-bleu">{r.ok}{suite}</p>;
  }
  return null;
}

export function ActionsEtape(props: {
  programmeId: string;
  code: string;
  titre: string;
  statut: string;
  executable: boolean;
  iaDisponible: boolean;
  precision: string;
  correction: SortieTexte | null;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [retour, setRetour] = useState<ResultatAction | null>(null);
  const [precision, setPrecision] = useState(props.precision);
  const [edition, setEdition] = useState(false);
  const [etatCorrection, corriger, correctionEnCours] = useActionState(
    corrigerEtape.bind(null, props.programmeId, props.code),
    {} as ResultatAction,
  );

  const lancer = () =>
    demarrer(async () => {
      setRetour(null);
      setRetour(await lancerEtape(props.programmeId, props.code, precision));
      router.refresh();
    });
  const garder = () =>
    demarrer(async () => {
      setRetour(await garderEtape(props.programmeId, props.code));
      router.refresh();
    });

  const deja = ["termine", "obsolete", "erreur"].includes(props.statut);
  return (
    <div className="space-y-3 border-t border-gris pt-4">
      {props.executable ? (
        <div className="space-y-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Précision pour cette exécution (facultatif)
            <textarea
              value={precision}
              onChange={(e) => setPrecision(e.target.value)}
              rows={2}
              maxLength={2000}
              placeholder="Ex. : public d’agents de maîtrise, insister sur les cas de maintenance"
              className="rounded-xl border border-gris p-2 font-normal"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={lancer} disabled={enCours || !props.iaDisponible || props.statut === "en_cours"} className={boutonPlein}>
              {deja ? "Relancer l’étape" : "Lancer l’étape"}
            </button>
            {props.statut === "obsolete" && (
              <button type="button" onClick={garder} disabled={enCours} className={boutonContour}>Garder telle quelle</button>
            )}
            {props.correction && !edition && (
              <button type="button" onClick={() => setEdition(true)} className={boutonContour}>Corriger à la main</button>
            )}
          </div>
          {enCours && <p role="status" className="text-texte">Exécution de {props.code} en cours : comptez une à trois minutes.</p>}
        </div>
      ) : (
        <p className="text-sm text-texte">Terminez d’abord les étapes précédentes.</p>
      )}
      <Retour r={retour} />

      {props.correction && edition && (
        <form action={corriger} className="space-y-2 rounded-xl bg-creme p-4" aria-label={`Corriger ${props.code}`}>
          <label className="flex flex-col gap-1 text-sm font-semibold">Analyse
            <textarea name="synthese" defaultValue={props.correction.synthese} rows={12} className="rounded-xl border border-gris p-2 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Points clés (un par ligne)
            <textarea name="points_cles" defaultValue={props.correction.points_cles.join("\n")} rows={4} className="rounded-xl border border-gris p-2 font-normal" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">À valider par l’équipe (un par ligne)
            <textarea name="points_a_valider" defaultValue={props.correction.points_a_valider.join("\n")} rows={3} className="rounded-xl border border-gris p-2 font-normal" />
          </label>
          <div className="flex gap-2">
            <button disabled={correctionEnCours} className={boutonPlein}>Enregistrer la correction</button>
            <button type="button" onClick={() => setEdition(false)} className={boutonContour}>Fermer</button>
          </div>
          <p className="text-sm text-texte">Les étapes suivantes déjà terminées passeront « à relancer ».</p>
          <Retour r={etatCorrection} />
        </form>
      )}
    </div>
  );
}

/** Enchaîne les étapes restantes une par une, en s'arrêtant à la première erreur. */
export function EnchainerEtapes({ programmeId, codes, iaDisponible }: { programmeId: string; codes: string[]; iaDisponible: boolean }) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [avancement, setAvancement] = useState<string | null>(null);
  const [retour, setRetour] = useState<ResultatAction | null>(null);

  const enchainer = () =>
    demarrer(async () => {
      setRetour(null);
      for (const [i, code] of codes.entries()) {
        setAvancement(`${code} en cours (${i + 1} sur ${codes.length})…`);
        const r = await lancerEtape(programmeId, code, "");
        router.refresh();
        if (r.erreur) {
          setRetour({ erreur: `${code} : ${r.erreur}` });
          setAvancement(null);
          return;
        }
      }
      setAvancement(null);
      setRetour({ ok: "Toutes les étapes sont terminées." });
    });

  if (!codes.length) return <p className="font-semibold text-bleu">Toutes les étapes sont terminées.</p>;
  return (
    <div className="space-y-2">
      <button type="button" onClick={enchainer} disabled={enCours || !iaDisponible} className={boutonPlein}>
        Enchaîner les {codes.length} étape(s) restante(s)
      </button>
      {avancement && <p role="status" className="text-texte">{avancement}</p>}
      <Retour r={retour} />
    </div>
  );
}
