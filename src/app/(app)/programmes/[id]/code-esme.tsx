"use client";
import { useActionState, useState } from "react";
import type { CodificationProgramme } from "@/lib/codes-esme";
import { attribuerCode, enregistrerClient, validerCodeBase, type EtatCode } from "./code-esme-actions";

const champ = "rounded-xl border border-gris bg-white px-3 py-2 text-sm font-normal";
const boutonPlein = "rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const boutonTrait = "rounded-xl border-2 border-bleu px-4 py-1.5 text-sm font-bold text-bleu hover:bg-bleu hover:text-white disabled:opacity-50";

function Message({ etat }: { etat: EtatCode }) {
  if (etat.ok) return <p role="status" className="text-sm text-bleu">{etat.ok}</p>;
  if (etat.erreur) return <p role="alert" className="text-sm text-framboise-fonce">{etat.erreur}</p>;
  return null;
}

type FormationCatalogue = { ref: string; titre: string };

/** Code ESME de la formation (process d'enregistrement Inter / Intra). */
export function CarteCodeEsme({ c, equipe, catalogue }: { c: CodificationProgramme; equipe: boolean; catalogue: FormationCatalogue[] }) {
  const [etatCode, attribuer, enCoursCode] = useActionState<EtatCode, FormData>(attribuerCode, {});
  const [etatValide, valider, enCoursValide] = useActionState<EtatCode, FormData>(validerCodeBase, {});
  const [etatClient, enregistrer, enCoursClient] = useActionState<EtatCode, FormData>(enregistrerClient, {});
  const [changer, setChanger] = useState(false);
  const [copie, setCopie] = useState(false);
  const publiee = c.statut === "publie";
  const modifiable = equipe && !publiee;
  const typeLibelle = c.type === "inter" ? "Inter" : c.type === "intra" ? "Intra" : "—";

  const formulaireBase = (libelle: string, defaut: string | null) => (
    <form action={attribuer} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="programme_id" value={c.id} />
      <label className="flex flex-col gap-1 text-sm font-semibold">Code de base
        <input name="code_base" list={`base-${c.id}`} defaultValue={defaut ?? ""} required maxLength={12} className={`${champ} w-32`} />
        <datalist id={`base-${c.id}`}>{catalogue.map((f) => <option key={f.ref} value={f.ref}>{f.titre}</option>)}</datalist>
      </label>
      <button disabled={enCoursCode} className={boutonPlein}>{libelle}</button>
    </form>
  );

  return (
    <div data-testid="code-esme" className="space-y-3">
      <h2 className="text-lg font-extrabold text-bleu">Code ESME</h2>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-semibold">Code</dt>
        <dd className="font-mono font-bold">{c.ref ?? "—"}</dd>
        {c.estCodeEsme && <><dt className="font-semibold">Code de base</dt><dd className="font-mono">{c.codeBase ?? "—"}</dd></>}
        <dt className="font-semibold">Type</dt><dd>{typeLibelle}</dd>
        <dt className="font-semibold">Client</dt><dd>{c.client || "—"}</dd>
        {c.codeClient && <><dt className="font-semibold">Code client</dt><dd className="font-mono">{c.codeClient}</dd></>}
        {c.parcours && <><dt className="font-semibold">Parcours / ordre</dt><dd>{c.parcours}</dd></>}
      </dl>

      {publiee ? (
        <p className="text-sm text-texte">Formation publiée : sa référence et ses informations ne changent pas.</p>
      ) : c.refCatalogue ? (
        <p className="text-sm text-texte">Formation du catalogue reprise telle quelle : elle garde son code catalogue.</p>
      ) : !c.estCodeEsme ? (
        <div className="space-y-2 rounded-xl bg-rose/30 p-3">
          <p className="text-sm font-semibold text-framboise-fonce">Cette formation n’a pas encore de code ESME (code de base + X + numéro).</p>
          {modifiable && (
            <>
              <p className="text-sm">Code de base proposé : la formation du catalogue la plus proche par l’intitulé. Reprenez celui de la demande s’il y en a un.</p>
              {formulaireBase("Attribuer le code ESME", c.baseProposee)}
              <Message etat={etatCode} />
            </>
          )}
        </div>
      ) : (
        modifiable && (
          <div className="space-y-2">
            {c.aValider && (
              <div className="space-y-2 rounded-xl bg-rose/30 p-3">
                <p className="text-sm font-semibold text-framboise-fonce">
                  Code de base {c.codeBase} proposé automatiquement (formation du catalogue la plus proche) : à valider avant de reporter le code.
                </p>
                <div className="flex flex-wrap gap-2">
                  <form action={valider}>
                    <input type="hidden" name="programme_id" value={c.id} />
                    <button disabled={enCoursValide} className={boutonPlein}>Valider {c.codeBase}</button>
                  </form>
                  {!changer && <button type="button" onClick={() => setChanger(true)} className={boutonTrait}>Changer le code de base</button>}
                </div>
                <Message etat={etatValide} />
              </div>
            )}
            {!c.aValider && !changer && (
              <button type="button" onClick={() => setChanger(true)} className="text-sm font-semibold text-bleu underline">Changer le code de base</button>
            )}
            {changer && (
              <div className="space-y-1">
                <p className="text-sm text-texte">Un nouveau numéro est attribué ; {c.ref} reste pris dans le registre (jamais réutilisé), noté « abandonné ».</p>
                {formulaireBase("Attribuer un nouveau code", c.codeBase)}
              </div>
            )}
            <Message etat={etatCode} />
          </div>
        )
      )}

      {modifiable && (
        <details className="rounded-xl bg-creme px-3 py-2">
          <summary className="cursor-pointer text-sm font-semibold text-bleu">Client, code client, parcours</summary>
          <form action={enregistrer} className="mt-3 grid gap-2">
            <input type="hidden" name="programme_id" value={c.id} />
            <label className="flex flex-col gap-1 text-sm font-semibold">Client
              <input name="client" defaultValue={c.client ?? ""} maxLength={120} className={champ} placeholder="FORMAPELEC" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Code client <span className="font-normal text-texte">(seulement si le client a ses propres codes ; jamais le code ESME)</span>
              <input name="code_client" defaultValue={c.codeClient ?? ""} maxLength={40} className={champ} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Parcours / ordre
              <input name="parcours_ordre" defaultValue={c.parcours ?? ""} maxLength={120} className={champ} placeholder="Inter FORMAPELEC – 1/3" />
            </label>
            <button disabled={enCoursClient} className={`${boutonPlein} justify-self-start`}>Enregistrer</button>
            <Message etat={etatClient} />
          </form>
        </details>
      )}

      {c.ligneTableau && equipe && (
        <div className="space-y-1">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(c.ligneTableau!);
              setCopie(true);
            }}
            className={boutonTrait}
          >
            {copie ? "Ligne copiée" : "Copier la ligne pour le Tableau de suivi"}
          </button>
          <p className="text-xs text-texte">À coller dans le Tableau de suivi des références (onglet Formations), colonne Code : les 11 colonnes du process, datées d’aujourd’hui.</p>
        </div>
      )}
    </div>
  );
}
