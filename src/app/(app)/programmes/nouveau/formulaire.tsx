"use client";
import { useActionState } from "react";
import { genererProgramme, type Etat } from "./actions";

const champ = "rounded-xl border border-gris bg-white px-3 py-2";

type Thematique = { code: string; libelle: string; famille: string };

type Depart = { idee_id: string; idee: string; thematique: string; catalogue: string; public: string };
type FormationCatalogue = { ref: string; titre: string };

export function FormulaireGeneration({ thematiques, iaDisponible, depart, catalogue = [] }: { thematiques: Thematique[]; iaDisponible: boolean; depart?: Depart; catalogue?: FormationCatalogue[] }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(genererProgramme, {});
  return (
    <form action={action} className="space-y-5">
      {depart && <input type="hidden" name="idee_id" value={depart.idee_id} />}
      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 font-semibold">Type de formation</legend>
          <div className="flex gap-2">
            {[["inter", "Inter-entreprises"], ["intra", "Intra-entreprise"]].map(([v, l]) => (
              <label key={v} className="flex cursor-pointer items-center gap-2 rounded-full border border-gris bg-white px-4 py-2 has-[:checked]:border-bleu has-[:checked]:bg-bleu has-[:checked]:text-white">
                <input type="radio" name="type" value={v} defaultChecked={v === "inter"} className="sr-only" />
                {l}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1 font-semibold">
          Nom de la formation
          <input name="titre" maxLength={160} className={`${champ} font-normal`} placeholder="Facultatif : sinon Claude propose un intitulé" />
        </label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="flex flex-col gap-1 font-semibold">
          Client
          <input name="client" maxLength={120} className={`${champ} font-normal`} placeholder="Ex. : FORMAPELEC (facultatif)" />
        </label>
        <label className="flex flex-col gap-1 font-semibold">
          Code de base du code ESME
          <input name="code_base" list="codes-catalogue" maxLength={12} className={`${champ} font-normal`} placeholder="Ex. : IA 100 (facultatif)" />
          <datalist id="codes-catalogue">
            {catalogue.map((f) => <option key={f.ref} value={f.ref}>{f.titre}</option>)}
          </datalist>
          <span className="text-sm font-normal text-texte">
            Celui de la demande (client ou direction). Laissé vide : Forge propose la formation du catalogue la plus proche, à valider. Le code sera « code de base + X + numéro » (IA 100X2).
          </span>
        </label>
      </div>
      <label className="flex flex-col gap-1 font-semibold">
        Idée de formation
        <textarea
          name="idee"
          required
          rows={4}
          defaultValue={etat.idee ?? depart?.idee}
          placeholder="Ex. : IA générative pour chefs de projet industriels"
          className={`${champ} font-normal`}
        />
        <span className="text-sm font-normal text-texte">Une phrase suffit ; précisez si besoin le contexte, le public ou un enjeu.</span>
      </label>

      <details className="rounded-xl bg-creme px-4 py-3" open={Boolean(depart)}>
        <summary className="cursor-pointer font-semibold text-bleu">Contraintes facultatives</summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">Thématique
            <select name="thematique" defaultValue={depart?.thematique ?? ""} className={champ}>
              <option value="">Laisser l’IA proposer</option>
              {thematiques.map((t) => <option key={t.code} value={t.code}>{t.code} : {t.libelle}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Durée
            <select name="duree_jours" defaultValue="" className={champ}>
              <option value="">Laisser l’IA proposer</option>
              <option value="0.5">½ journée</option>
              <option value="1">1 jour</option>
              <option value="2">2 jours</option>
              <option value="3">3 jours</option>
              <option value="4">4 jours</option>
              <option value="5">5 jours</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Modalité
            <select name="modalite" defaultValue="" className={champ}>
              <option value="">Laisser l’IA proposer</option>
              <option>Présentiel</option>
              <option>Distanciel</option>
              <option>Distanciel ou présentiel</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Catalogue
            <select name="catalogue" defaultValue={depart?.catalogue ?? ""} className={champ}>
              <option value="">Laisser l’IA proposer</option>
              <option value="socle">Socle</option>
              <option value="niche">Niche</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold md:col-span-2">Public visé
            <input name="public" defaultValue={depart?.public} className={champ} placeholder="Ex. : chefs de projet et PMO de sites industriels" />
          </label>
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-4">
        <button
          disabled={enCours || !iaDisponible}
          className="rounded-xl bg-bleu px-6 py-3 font-bold text-white hover:bg-nuit disabled:opacity-60"
        >
          {enCours ? "Conception en cours…" : "Générer la fiche"}
        </button>
        {enCours && (
          <p role="status" className="text-texte">
            Claude rédige la fiche au format catalogue : comptez une à trois minutes.
          </p>
        )}
      </div>
      {etat.erreur && <p role="alert" className="font-semibold text-framboise-fonce">{etat.erreur}</p>}
    </form>
  );
}
