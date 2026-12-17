"use client";
import { useId } from "react";
import { leverPoint, modifierEcran, modifierModule } from "@/app/(app)/elearning/actions";
import { LIBELLES_ACTIVITE, TYPES_ACTIVITE } from "@/lib/elearning/regles";
import {
  EVALUATIONS, LIBELLES_EVALUATION, LIBELLES_MOUVEMENT, MOUVEMENTS,
  type ContenuEcran, type ModuleStoryboard,
} from "@/lib/elearning/storyboard";
import { BoutonAction, Formulaire } from "./commun";
import { champ } from "./styles";

/** Corriger un écran à la main (il est alors marqué « corrigé à la main »). */
export function EditionEcran({ id, ecranId, identifiant, c, sequences, nbObjectifs }: {
  id: string; ecranId: string; identifiant: string; c: ContenuEcran; sequences: number[]; nbObjectifs: number;
}) {
  const u = useId();
  const cle = JSON.stringify(c);
  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm font-semibold text-bleu">Modifier {identifiant}</summary>
      <Formulaire action={modifierEcran.bind(null, id, ecranId)} className="mt-2 space-y-2 rounded-xl bg-creme/60 p-3 text-sm">
        {/* Clé sur les valeurs enregistrées : les <select> reprennent la nouvelle valeur après enregistrement. */}
        <div key={cle} className="space-y-2">
          <label className="block font-semibold">Titre
            <input name="titre" defaultValue={c.titre} className={`${champ} mt-1`} />
          </label>
          <div className="grid gap-2 md:grid-cols-5">
            <div><label className="font-semibold" htmlFor={`${u}-mvt`}>Mouvement</label>
              <select id={`${u}-mvt`} name="mouvement" defaultValue={c.mouvement} className={`${champ} mt-1`}>
                {MOUVEMENTS.map((m) => <option key={m} value={m}>{LIBELLES_MOUVEMENT[m]}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-type`}>Activité</label>
              <select id={`${u}-type`} name="type_activite" defaultValue={c.type_activite} className={`${champ} mt-1`}>
                {TYPES_ACTIVITE.map((t) => <option key={t} value={t}>{LIBELLES_ACTIVITE[t]}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-eval`}>Évaluation</label>
              <select id={`${u}-eval`} name="evaluation" defaultValue={c.evaluation} className={`${champ} mt-1`}>
                {EVALUATIONS.map((v) => <option key={v} value={v}>{LIBELLES_EVALUATION[v]}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-seq`}>Séquence</label>
              <select id={`${u}-seq`} name="sequence" defaultValue={c.sequence} className={`${champ} mt-1`}>
                {sequences.map((o) => <option key={o} value={o}>S{o}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-obj`}>Objectif</label>
              <select id={`${u}-obj`} name="objectif" defaultValue={c.objectif} className={`${champ} mt-1`}>
                {Array.from({ length: nbObjectifs }, (_, i) => <option key={i + 1} value={i + 1}>Objectif {i + 1}</option>)}
              </select></div>
          </div>
          <label className="block font-semibold">Intention pédagogique
            <input name="intention" defaultValue={c.intention} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Contenu affiché (environ 80 mots)
            <textarea name="contenu" rows={4} defaultValue={c.contenu} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Réponses, distracteurs et feedbacks
            <textarea name="reponses" rows={4} defaultValue={c.reponses} className={`${champ} mt-1`} />
          </label>
          <div className="grid gap-2 md:grid-cols-[3fr_1fr]">
            <label className="font-semibold">Média et alternative textuelle
              <input name="medias" defaultValue={c.medias} className={`${champ} mt-1`} />
            </label>
            <label className="font-semibold">Durée du média (min)
              <input name="duree_media_min" type="number" min={0} max={30} step={0.5} defaultValue={c.duree_media_min} className={`${champ} mt-1`} />
            </label>
          </div>
          <label className="block font-semibold">Branchements
            <input name="branchements" defaultValue={c.branchements} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Sources (une par ligne)
            <textarea name="sources" rows={2} defaultValue={c.sources.join("\n")} className={`${champ} mt-1`} />
          </label>
        </div>
      </Formulaire>
    </details>
  );
}

/** Corriger le scénario d'un module. */
export function EditionModule({ id, n, m }: { id: string; n: number; m: ModuleStoryboard }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-sm font-semibold text-bleu">Modifier le module {n}</summary>
      <Formulaire action={modifierModule.bind(null, id, n)} className="mt-2 space-y-2 rounded-xl bg-creme/60 p-3 text-sm">
        <div key={JSON.stringify(m)} className="space-y-2">
          <div className="grid gap-2 md:grid-cols-[3fr_1fr]">
            <label className="font-semibold">Titre
              <input name="titre" defaultValue={m.titre} className={`${champ} mt-1`} />
            </label>
            <label className="font-semibold">Durée visée (min)
              <input name="duree_visee_min" type="number" min={5} max={30} defaultValue={m.duree_visee_min} className={`${champ} mt-1`} />
            </label>
          </div>
          <label className="block font-semibold">Objectif opérationnel
            <input name="objectif_operationnel" defaultValue={m.objectif_operationnel} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Rappel actif du module précédent
            <input name="rappel_actif" defaultValue={m.rappel_actif} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Production de l’apprenant
            <input name="production" defaultValue={m.production} className={`${champ} mt-1`} />
          </label>
        </div>
      </Formulaire>
    </details>
  );
}

export function LeverPoint({ id, ecranId, index }: { id: string; ecranId: string; index: number }) {
  return (
    <BoutonAction action={leverPoint.bind(null, id, ecranId, index)} className="text-xs font-bold text-bleu underline disabled:opacity-60">
      Marquer comme vérifié
    </BoutonAction>
  );
}
