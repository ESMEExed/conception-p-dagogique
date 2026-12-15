"use client";
import { useActionState } from "react";
import { genererNumero, modifierNumero, repondreQuiz, type EtatEdition, type EtatGeneration, type EtatQuiz } from "./actions";
import type { Question, Rubrique } from "@/lib/newsletter/regles";

const champ = "rounded-xl border-2 border-gris bg-white px-3 py-2 font-normal";
const bouton = "rounded-full bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit disabled:opacity-60";

export function FormulaireGeneration({ debut, fin, iaDisponible }: { debut: string; fin: string; iaDisponible: boolean }) {
  const [etat, action, enCours] = useActionState<EtatGeneration, FormData>(genererNumero, {});
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Veille du
          <input type="date" name="debut" defaultValue={debut} className={champ} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">au
          <input type="date" name="fin" defaultValue={fin} className={champ} />
        </label>
        <button disabled={enCours || !iaDisponible} className={bouton}>Rédiger la newsletter</button>
      </div>
      {!iaDisponible && <p className="text-sm text-texte">Rédaction indisponible : la clé ANTHROPIC_API_KEY n’est pas configurée.</p>}
      {enCours && <p role="status" className="text-texte">Rédaction de la newsletter et du quiz à partir de la veille : comptez une à deux minutes.</p>}
      {etat.erreur && <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}

export function FormulaireEdition({ id, titre, edito, rubriques }: { id: string; titre: string; edito: string; rubriques: Rubrique[] }) {
  const [etat, action, enCours] = useActionState<EtatEdition, FormData>(modifierNumero.bind(null, id), {});
  return (
    <form action={action} className="space-y-4">
      <label className="flex flex-col gap-1 font-semibold">Titre
        <input name="titre" required defaultValue={titre} className={champ} />
      </label>
      <label className="flex flex-col gap-1 font-semibold">Édito
        <textarea name="edito" rows={4} defaultValue={edito} className={champ} />
      </label>
      {rubriques.map((r, i) => (
        <fieldset key={i} className="space-y-2 rounded-xl border-2 border-gris p-4">
          <legend className="px-2 font-bold text-bleu">Rubrique {i + 1}</legend>
          <label className="flex flex-col gap-1 text-sm font-semibold">Titre
            <input name={`rubrique_titre_${i}`} defaultValue={r.titre} className={champ} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Texte
            <textarea name={`rubrique_texte_${i}`} rows={6} defaultValue={r.texte} className={champ} />
          </label>
        </fieldset>
      ))}
      <button disabled={enCours} className={bouton}>Enregistrer les modifications</button>
      {etat.ok && <p role="status" className="font-semibold text-bleu">Modifications enregistrées.</p>}
      {etat.erreurs?.map((e) => <p key={e} role="alert" className="font-semibold text-framboise-fonce">{e}</p>)}
    </form>
  );
}

export function FormulaireQuiz({ id, quiz }: { id: string; quiz: Question[] }) {
  const [etat, action, enCours] = useActionState<EtatQuiz, FormData>(repondreQuiz.bind(null, id, quiz.length), {});
  return (
    <form action={action} className="space-y-5">
      {quiz.map((q, i) => (
        <fieldset key={i} className="space-y-2">
          <legend className="font-bold">{i + 1}. {q.question}</legend>
          {q.choix.map((c, j) => (
            <label key={j} className="flex items-start gap-2">
              <input type="radio" name={`q_${i}`} value={j} required className="mt-1" />
              <span>{c}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <button disabled={enCours} className={bouton}>Valider mes réponses</button>
      {etat.erreur && <p role="alert" className="rounded-xl bg-framboise/15 p-3 font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
