"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FORMES_SCHEMA, LIBELLES_FORME_SCHEMA, type Activite } from "@/lib/elearning/activites";
import { LIBELLES_CHAMPS, modeleChoixBranche, modeleElement, nomElement } from "@/lib/elearning/editeur";
import { enregistrerActivite } from "@/app/(app)/elearning/editeur-actions";
import { Message, useEtatGarde } from "./commun";
import { boutonPrincipal, champ } from "./styles";

type Chemin = (string | number)[];
type Json = unknown;

/** Champs longs (zone de texte) ; les autres tiennent sur une ligne. */
const LONGS = new Set([
  "situation", "contenu", "texte", "feedback", "explication", "bilan", "modele", "exemple_expert", "enonce", "consigne", "a_retenir", "question", "indice", "indicateur",
  "detail", "feedback_bas", "feedback_haut", "action", "pourquoi", "question_recul", "lien", "aide", "script", "transcription", "alternative",
  "introduction", "exemple",
]);
/** Nombres entiers positifs (rang) ; les autres (curseur, temps des sous-titres) acceptent les décimales. */
const ENTIERS = new Set(["rang"]);
const CHOIX_FIXES: Record<string, { valeur: string; libelle: string }[]> = {
  type: [{ valeur: "unique", libelle: "Choix unique" }, { valeur: "multiple", libelle: "Choix multiple" }],
  mode: [{ valeur: "categories", libelle: "Tri dans des catégories" }, { valeur: "ordre", libelle: "Remise en ordre" }],
  nature: [{ valeur: "video", libelle: "Vidéo" }, { valeur: "audio", libelle: "Audio" }],
  forme: FORMES_SCHEMA.map((valeur) => ({ valeur, libelle: LIBELLES_FORME_SCHEMA[valeur] })),
};

function fixer(obj: Json, chemin: Chemin, valeur: Json): Json {
  if (!chemin.length) return valeur;
  const [k, ...reste] = chemin;
  if (Array.isArray(obj)) return obj.map((x, i) => (i === k ? fixer(x, reste, valeur) : x));
  const o = obj as Record<string, Json>;
  return { ...o, [k]: fixer(o[k as string], reste, valeur) };
}

/**
 * Modification à la main de l'activité d'un écran, champ par champ, pour toutes les formes :
 * textes, bonnes réponses, feedbacks, éléments ajoutés, retirés ou déplacés. L'activité
 * enregistrée est vérifiée par le serveur et marquée « corrigée à la main ».
 */
export function EditeurActivite({ id, ecranId, activite }: { id: string; ecranId: string; activite: Activite }) {
  const [a, setA] = useState<Json>(activite);
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useEtatGarde(`activite:${ecranId}`);
  const router = useRouter();
  const modifie = JSON.stringify(a) !== JSON.stringify(activite);
  const maj = (chemin: Chemin, valeur: Json) => setA((p: Json) => fixer(p, chemin, valeur));

  // Cibles possibles d'un choix de scénario, catégories d'un tri
  const racine = a as Record<string, Json>;
  const cibles = racine.genre === "branches"
    ? [...((racine.noeuds as { id: string }[]) ?? []).map((n) => n.id), ...((racine.fins as { id: string }[]) ?? []).map((f) => f.id)].filter(Boolean)
    : [];
  const categories = racine.genre === "tri" ? ((racine.categories as string[]) ?? []).filter(Boolean) : [];

  // Fonction de rendu (et non composant) : les champs gardent le focus pendant la saisie
  function rendre(v: Json, chemin: Chemin, noms: string[]): ReactNode {
    const cle = String([...chemin].reverse().find((k) => typeof k === "string") ?? "");
    const libelle = noms.join(" · ");
    const court = noms[noms.length - 1];
    if (Array.isArray(v)) {
      const liste = cle;
      const dansBranche = racine.genre === "branches" && liste === "choix";
      return (
        <fieldset className="rounded-xl border border-gris/70 p-3">
          <legend className="px-1 text-sm font-extrabold text-nuit">{court}</legend>
          <ol className="space-y-3">
            {v.map((x, i) => {
              const nom = nomElement(liste, i, String(racine.genre));
              const base = [...noms.slice(0, -1), nom];
              const bouger = (d: number) => {
                const l = [...v];
                [l[i], l[i + d]] = [l[i + d], l[i]];
                maj(chemin, l);
              };
              return (
                <li key={i} className="rounded-lg bg-nuit/[0.03] p-2">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-texte">{nom}</span>
                    <span className="ml-auto flex gap-1">
                      <button type="button" className="rounded px-1.5 text-sm text-bleu hover:bg-bleu/10 disabled:opacity-30" disabled={i === 0} aria-label={`Monter : ${base.join(" · ")}`} onClick={() => bouger(-1)}>↑</button>
                      <button type="button" className="rounded px-1.5 text-sm text-bleu hover:bg-bleu/10 disabled:opacity-30" disabled={i === v.length - 1} aria-label={`Descendre : ${base.join(" · ")}`} onClick={() => bouger(1)}>↓</button>
                      <button type="button" className="rounded px-1.5 text-sm font-semibold text-framboise-fonce hover:bg-framboise/10" aria-label={`Retirer : ${base.join(" · ")}`} onClick={() => maj(chemin, v.filter((_, j) => j !== i))}>Retirer</button>
                    </span>
                  </div>
                  {rendre(x, [...chemin, i], base)}
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-bleu underline"
            onClick={() => maj(chemin, [...v, dansBranche ? modeleChoixBranche() : modeleElement(liste, String(racine.genre))])}
          >
            Ajouter : {nomElement(liste, v.length, String(racine.genre)).replace(/ \d+$/, "").toLowerCase()}
          </button>
        </fieldset>
      );
    }
    if (v && typeof v === "object") {
      return (
        <div className="space-y-2">
          {Object.entries(v as Record<string, Json>).filter(([k]) => k !== "genre").map(([k, x]) => (
            <div key={k}>{rendre(x, [...chemin, k], [...noms, LIBELLES_CHAMPS[k] ?? k])}</div>
          ))}
        </div>
      );
    }
    const etiquette = <span className="mb-0.5 block text-xs font-semibold text-texte">{court}</span>;
    if (typeof v === "boolean") {
      return (
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={v} aria-label={libelle} onChange={(e) => maj(chemin, e.target.checked)} />
          {court}
        </label>
      );
    }
    if (typeof v === "number") {
      const entier = ENTIERS.has(cle);
      return (
        <label className="block">
          {etiquette}
          <input
            type="number" min={entier ? 0 : undefined} step={entier ? 1 : "any"} className={`${champ} w-28`} value={v} aria-label={libelle}
            onChange={(e) => { const n = Number(e.target.value) || 0; maj(chemin, entier ? Math.max(0, Math.round(n)) : n); }}
          />
        </label>
      );
    }
    if (cle === "fichier") {
      // Rempli par le dépôt du média (sous l'activité), jamais à la main
      return (
        <p className="text-sm">
          {etiquette}
          {v ? <span className="font-semibold">{String(v)}</span> : <span className="text-texte">Aucun fichier : déposez le média ci-dessous.</span>}
        </p>
      );
    }
    const options = CHOIX_FIXES[cle] ?? (cle === "vers" || cle === "depart" ? cibles.map((c) => ({ valeur: c, libelle: c })) : cle === "categorie" && racine.mode !== "ordre" ? categories.map((c) => ({ valeur: c, libelle: c })) : null);
    if (options) {
      const connu = options.some((o) => o.valeur === v);
      return (
        <label className="block">
          {etiquette}
          <select className={champ} value={String(v)} aria-label={libelle} onChange={(e) => maj(chemin, e.target.value)}>
            {!connu && <option value={String(v)}>{v ? `${String(v)} (inconnu)` : "— Choisir —"}</option>}
            {options.map((o) => <option key={o.valeur} value={o.valeur}>{o.libelle}</option>)}
          </select>
        </label>
      );
    }
    return (
      <label className="block">
        {etiquette}
        {LONGS.has(cle)
          ? <textarea className={champ} rows={2} value={String(v ?? "")} aria-label={libelle} onChange={(e) => maj(chemin, e.target.value)} />
          : <input className={champ} value={String(v ?? "")} aria-label={libelle} onChange={(e) => maj(chemin, e.target.value)} />}
      </label>
    );
  }

  return (
    <div>
      {rendre(a, [], [])}
      <div className="sticky bottom-0 mt-3 flex flex-wrap items-center gap-3 bg-white/90 py-2 backdrop-blur">
        <button
          type="button"
          className={boutonPrincipal}
          disabled={enCours || !modifie}
          onClick={() => demarrer(async () => { setEtat(await enregistrerActivite(id, ecranId, JSON.stringify(a))); router.refresh(); })}
        >
          {enCours ? "Enregistrement…" : "Enregistrer l’activité"}
        </button>
        {modifie && <button type="button" className="text-sm font-semibold text-bleu underline" onClick={() => setA(activite)}>Annuler les changements</button>}
        <Message etat={etat} />
      </div>
    </div>
  );
}

