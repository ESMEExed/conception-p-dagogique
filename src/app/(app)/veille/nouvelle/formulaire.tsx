"use client";
import { startTransition, useActionState } from "react";
import { creerNote, type EtatNote } from "../actions";
import { DISPOSITIFS, ENJEUX, SECTEURS } from "@/lib/idees/referentiel";
import { FLUX, FLUX_ACTIFS, NB_FAITS_SAISIE } from "@/lib/veille/regles";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal";

export function FormulaireNote({ thematiques }: { thematiques: { code: string; libelle: string }[] }) {
  const [etat, action, enCours] = useActionState<EtatNote, FormData>(creerNote, {});
  return (
    // Soumission par transition : pas de réinitialisation automatique, la saisie reste en place après un refus
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const donnees = new FormData(e.currentTarget);
        startTransition(() => action(donnees));
      }}
    >
      {!!etat.erreurs?.length && (
        <div role="alert" className="rounded-xl bg-framboise/15 p-4 text-framboise-fonce">
          <p className="font-bold">Note non enregistrée</p>
          <ul className="mt-1 list-disc pl-6">{etat.erreurs.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <label className="flex flex-col gap-1 font-semibold">Flux
          <select name="flux" required defaultValue="" className={champ}>
            <option value="" disabled>Choisir…</option>
            {FLUX_ACTIFS.map((f) => <option key={f} value={f}>{FLUX[f].libelle}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">Date de publication
          <input type="date" name="date_publication" className={champ} />
        </label>
        <label className="flex flex-col gap-1 font-semibold">Thématique
          <select name="thematique" defaultValue="" className={champ}>
            <option value="">Aucune</option>
            {thematiques.map((t) => <option key={t.code} value={t.code}>{t.code} – {t.libelle}</option>)}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1 font-semibold">Titre
        <input name="titre" required minLength={5} className={champ} />
      </label>
      <label className="flex flex-col gap-1 font-semibold">Résumé
        <textarea name="resume" rows={4} className={champ} placeholder="Ce qui change et ce que cela implique pour l’offre de formation." />
      </label>

      <fieldset className="space-y-3">
        <legend className="font-semibold">Faits sourcés</legend>
        <p className="text-sm text-texte">Pas d’URL, pas de fait : chaque fait renseigné doit porter l’adresse (http ou https) de la page où il a été lu.</p>
        {Array.from({ length: NB_FAITS_SAISIE }, (_, i) => (
          <div key={i} className="grid gap-2 rounded-xl bg-creme p-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-semibold md:col-span-2">Fait n° {i + 1}
              <textarea name={`fait_${i}`} rows={2} className={champ} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">URL du fait n° {i + 1}
              <input type="url" name={`url_${i}`} placeholder="https://…" className={champ} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Titre de la source n° {i + 1}
              <input name={`titre_source_${i}`} className={champ} />
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold md:col-span-2">Extrait cité n° {i + 1}
              <input name={`extrait_${i}`} className={champ} />
            </label>
          </div>
        ))}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-3">
        <fieldset>
          <legend className="font-semibold">Enjeux</legend>
          {ENJEUX.map((e) => (
            <label key={e} className="mt-1 flex items-start gap-2 text-sm"><input type="checkbox" name="tags_enjeux" value={e} className="mt-1 accent-bleu" />{e}</label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="font-semibold">Secteurs</legend>
          {SECTEURS.map((s) => (
            <label key={s} className="mt-1 flex items-start gap-2 text-sm"><input type="checkbox" name="tags_secteurs" value={s} className="mt-1 accent-bleu" />{s}</label>
          ))}
          <legend className="mt-4 font-semibold">Dispositifs</legend>
          {DISPOSITIFS.map(([c, l]) => (
            <label key={c} className="mt-1 flex items-start gap-2 text-sm"><input type="checkbox" name="tags_dispositifs" value={c} className="mt-1 accent-bleu" />{l}</label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1 font-semibold">Métiers
          <textarea name="tags_metiers" rows={3} className={champ} placeholder="chef de projet, responsable maintenance…" />
          <span className="text-sm font-normal text-texte">Séparés par des virgules.</span>
        </label>
      </div>

      <button disabled={enCours} className="rounded-full bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit disabled:opacity-60">
        {enCours ? "Enregistrement…" : "Enregistrer la note"}
      </button>
    </form>
  );
}
