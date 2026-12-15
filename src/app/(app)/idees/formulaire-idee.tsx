"use client";
import { useActionState, useState } from "react";
import type { EtatIdee } from "./actions";
import { DISPOSITIFS, ENJEUX, SECTEURS } from "@/lib/idees/referentiel";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal";

type Critere = { code: string; libelle: string; poids: number };
type Note = { id: string; titre: string };
export type ValeursIdee = {
  titre: string;
  description: string;
  objectif: string;
  enjeu: string;
  secteur: string;
  thematique: string | null;
  catalogue: "socle" | "niche" | null;
  public_cible: string;
  dispositifs: string[];
  duree_indicative: string;
  arguments: { texte: string; note_ids: string[] }[];
  risques: string[];
  plateau: boolean;
  scores: { critere: string; note: number; justification: string }[];
};

export function FormulaireIdee({
  action,
  criteres,
  thematiques,
  notes,
  valeurs,
  libelleBouton,
}: {
  action: (etat: EtatIdee, form: FormData) => Promise<EtatIdee>;
  criteres: Critere[];
  thematiques: { code: string; libelle: string }[];
  notes: Note[];
  valeurs?: ValeursIdee;
  libelleBouton: string;
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const note = (code: string) => valeurs?.scores.find((s) => s.critere === code);
  const [notesSaisies, setNotes] = useState<Record<string, number>>(
    Object.fromEntries(criteres.map((c) => [c.code, note(c.code)?.note ?? 0])),
  );
  const total = Math.round(Object.values(notesSaisies).reduce((s, n) => s + (Number.isFinite(n) ? n : 0), 0) * 10) / 10;

  return (
    <form action={envoyer} className="space-y-8">
      <fieldset className="grid gap-4 md:grid-cols-2">
        <legend className="mb-3 text-xl font-extrabold text-bleu">L’idée</legend>
        <label className="flex flex-col gap-1 font-semibold md:col-span-2">Intitulé
          <input name="titre" required minLength={5} defaultValue={valeurs?.titre} className={champ}
            placeholder="Ex. : IA générative pour chefs de projet industriels" />
        </label>
        <label className="flex flex-col gap-1 font-semibold md:col-span-2">Description
          <textarea name="description" rows={3} defaultValue={valeurs?.description} className={champ}
            placeholder="Le besoin, le contenu envisagé, ce que le participant saura faire." />
        </label>
        <label className="flex flex-col gap-1 font-semibold md:col-span-2">Objectif
          <textarea name="objectif" rows={2} defaultValue={valeurs?.objectif} className={champ}
            placeholder="Ce que la formation doit permettre : compétence acquise par le participant, gain pour l’entreprise." />
        </label>
        <fieldset className="md:col-span-2">
          <legend className="font-semibold">Catalogue <span className="font-normal text-texte">(obligatoire)</span></legend>
          <div className="mt-2 flex gap-6">
            {(["socle", "niche"] as const).map((c) => (
              <label key={c} className="flex items-center gap-2">
                <input type="radio" name="catalogue" value={c} required defaultChecked={valeurs?.catalogue === c} className="h-4 w-4 accent-bleu" />
                {c === "socle" ? "Socle : besoin large et récurrent" : "Niche : expertise pointue, public restreint"}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1 font-semibold">Enjeu
          <select name="enjeu" required defaultValue={valeurs?.enjeu ?? ""} className={champ}>
            <option value="" disabled>Choisir l’un des six enjeux</option>
            {ENJEUX.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">Secteur
          <select name="secteur" defaultValue={valeurs?.secteur ?? ""} className={champ}>
            <option value="">Non précisé</option>
            {SECTEURS.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">Thématique du catalogue
          <select name="thematique" defaultValue={valeurs?.thematique ?? ""} className={champ}>
            <option value="">À déterminer</option>
            {thematiques.map((t) => <option key={t.code} value={t.code}>{t.code} : {t.libelle}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 font-semibold">Durée indicative
          <input name="duree_indicative" defaultValue={valeurs?.duree_indicative} className={champ} placeholder="Ex. : 2 jours" />
        </label>
        <label className="flex flex-col gap-1 font-semibold md:col-span-2">Public cible
          <input name="public_cible" defaultValue={valeurs?.public_cible} className={champ} placeholder="Ex. : chefs de projet et PMO de sites industriels" />
        </label>
        <fieldset className="md:col-span-2">
          <legend className="font-semibold">Dispositifs</legend>
          <div className="mt-2 flex flex-wrap gap-6">
            {DISPOSITIFS.map(([code, libelle]) => (
              <label key={code} className="flex items-center gap-2">
                <input type="checkbox" name="dispositifs" value={code} defaultChecked={valeurs?.dispositifs.includes(code)} className="h-4 w-4 accent-bleu" />
                {libelle}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2 md:col-span-2">
          <input type="checkbox" name="plateau" defaultChecked={valeurs?.plateau} className="h-4 w-4 accent-bleu" />
          Suppose un plateau technique (manipulation d’équipements)
        </label>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-xl font-extrabold text-bleu">Arguments <span className="text-base font-normal text-texte">(3 à 5, reliés aux notes de veille si possible)</span></legend>
        {[0, 1, 2, 3, 4].map((i) => {
          const a = valeurs?.arguments[i];
          return (
            <div key={i} className={`grid gap-2 ${notes.length ? "md:grid-cols-[1fr_16rem]" : ""}`}>
              <label className="flex flex-col gap-1 text-sm font-semibold">Argument {i + 1}
                <input name={`argument_${i}`} defaultValue={a?.texte} className={champ} />
              </label>
              {notes.length > 0 && (
                <label className="flex flex-col gap-1 text-sm font-semibold">Notes de veille liées
                  <select name={`argument_${i}_notes`} multiple defaultValue={a?.note_ids} className={`${champ} h-[2.75rem] text-sm`}>
                    {notes.map((n) => <option key={n.id} value={n.id}>{n.titre}</option>)}
                  </select>
                </label>
              )}
            </div>
          );
        })}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="text-xl font-extrabold text-bleu">Risques et points de vigilance</span>
        <span className="text-sm text-texte">Un par ligne.</span>
        <textarea name="risques" rows={3} defaultValue={valeurs?.risques.join("\n")} className={champ} />
      </label>

      <fieldset>
        <legend className="mb-1 text-xl font-extrabold text-bleu">Note de pertinence</legend>
        <p className="mb-4 text-sm text-texte">Chaque critère est noté sur son poids (réglable par l’administration). Total : <strong className="text-bleu" data-testid="total-saisi">{total}</strong> / 100</p>
        <div className="space-y-3">
          {criteres.map((c) => (
            <div key={c.code} className="grid items-end gap-3 rounded-xl bg-creme p-3 md:grid-cols-[1fr_7rem_1.4fr]">
              <p className="font-semibold">{c.libelle}</p>
              <label className="flex flex-col gap-1 text-sm font-semibold">Note / {c.poids}
                <input
                  type="number" name={`note_${c.code}`} min={0} max={c.poids} step={0.5}
                  defaultValue={note(c.code)?.note ?? ""}
                  onChange={(e) => setNotes((n) => ({ ...n, [c.code]: Math.min(Number(e.target.value) || 0, c.poids) }))}
                  className={champ} aria-label={`Note ${c.libelle}`}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">Justification
                <input name={`justification_${c.code}`} defaultValue={note(c.code)?.justification} className={champ} aria-label={`Justification ${c.libelle}`} />
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <button disabled={enCours} className="rounded-full bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit disabled:opacity-60">
          {enCours ? "Enregistrement…" : libelleBouton}
        </button>
        <p className="text-sm text-texte">Une idée relevant d’une thématique exclue est enregistrée comme rejetée, avec le motif.</p>
      </div>
      {etat.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
