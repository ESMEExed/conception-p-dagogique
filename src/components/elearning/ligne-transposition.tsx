"use client";
import { useId, useState } from "react";
import { modifierLigne, proposerAutreLigne } from "@/app/(app)/elearning/actions";
import { DECISIONS, LIBELLES_ACTIVITE, LIBELLES_DECISION, TYPES_ACTIVITE, type LigneTransposition } from "@/lib/elearning/regles";
import { LIBELLES_BLOOM, NIVEAUX_BLOOM } from "@/lib/pipeline/schemas";
import { BoutonAction, Formulaire } from "./commun";
import { boutonSecondaire, champ } from "./styles";

/** Corriger une ligne à la main, ou demander une autre proposition à l'IA. */
export function EditionLigne({ id, ligne, ia }: { id: string; ligne: LigneTransposition & { id: string }; ia: boolean }) {
  const [consigne, setConsigne] = useState("");
  const u = useId();
  return (
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-bleu">Modifier S{ligne.ordre}</summary>
      <div className="mt-2 grid gap-4 rounded-xl bg-creme/60 p-3 lg:grid-cols-[2fr_1fr]">
        <Formulaire action={modifierLigne.bind(null, id, ligne.id)} className="space-y-2 text-sm">
          {/* La clé suit les valeurs enregistrées : après un enregistrement, les champs sont recréés
              avec les nouvelles valeurs (un <select> ne reprend pas seul sa nouvelle valeur par défaut). */}
          <div key={[ligne.decision, ligne.type_activite, ligne.bloom, ligne.activite, ligne.justification, ligne.duree_elearning_min, ligne.alerte].join("|")} className="space-y-2">
          <div className="grid gap-2 md:grid-cols-3">
            <div><label className="font-semibold" htmlFor={`${u}-decision`}>Décision</label>
              <select id={`${u}-decision`} name="decision" defaultValue={ligne.decision} className={`${champ} mt-1`}>
                {DECISIONS.map((d) => <option key={d} value={d}>{LIBELLES_DECISION[d]}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-type_activite`}>Activité</label>
              <select id={`${u}-type_activite`} name="type_activite" defaultValue={ligne.type_activite} className={`${champ} mt-1`}>
                {TYPES_ACTIVITE.map((t) => <option key={t} value={t}>{LIBELLES_ACTIVITE[t]}</option>)}
              </select></div>
            <div><label className="font-semibold" htmlFor={`${u}-bloom`}>Niveau de Bloom</label>
              <select id={`${u}-bloom`} name="bloom" defaultValue={ligne.bloom} className={`${champ} mt-1`}>
                <option value="">—</option>
                {NIVEAUX_BLOOM.map((b) => <option key={b} value={b}>{LIBELLES_BLOOM[b]}</option>)}
              </select></div>
          </div>
          <label className="block font-semibold">Activité proposée
            <textarea name="activite" rows={3} defaultValue={ligne.activite} className={`${champ} mt-1`} />
          </label>
          <label className="block font-semibold">Justification (une phrase)
            <input name="justification" defaultValue={ligne.justification} className={`${champ} mt-1`} />
          </label>
          <div className="grid gap-2 md:grid-cols-[1fr_3fr]">
            <label className="font-semibold">Durée e-learning (min)
              <input name="duree_elearning_min" type="number" min={0} max={240} defaultValue={ligne.duree_elearning_min} className={`${champ} mt-1`} />
            </label>
            <label className="font-semibold">Alerte
              <input name="alerte" defaultValue={ligne.alerte} className={`${champ} mt-1`} />
            </label>
          </div>
          </div>
        </Formulaire>
        <div className="text-sm">
          <p className="font-semibold">Autre proposition de l’IA</p>
          <p className="mt-1 text-xs text-texte">Remplace cette ligne seulement. Les autres lignes ne bougent pas.</p>
          <textarea
            value={consigne}
            onChange={(ev) => setConsigne(ev.target.value)}
            rows={3}
            aria-label={`Consigne pour une autre proposition sur S${ligne.ordre}`}
            placeholder="Facultatif : ex. « en temps synchrone », « plus concret pour des acheteurs publics »"
            className={`${champ} mt-2`}
          />
          <div className="mt-2">
            <BoutonAction action={() => proposerAutreLigne(id, ligne.id, consigne)} className={boutonSecondaire} attente="L’IA réfléchit… (environ une minute)">
              {ia ? "Autre proposition" : "IA non configurée"}
            </BoutonAction>
          </div>
        </div>
      </div>
    </details>
  );
}
