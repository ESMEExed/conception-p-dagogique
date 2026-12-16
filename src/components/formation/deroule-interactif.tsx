"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Deroule, LigneDeroule } from "@/lib/pipeline/schemas";
import { modifierDeroule, proposerSequence } from "@/app/(app)/programmes/[id]/deroule/actions";

const nombre = (n: number) => String(n).replace(".", ",");

const CHAMPS: { cle: keyof LigneDeroule; libelle: string; lignes: number }[] = [
  { cle: "objectif_general", libelle: "Objectif pédagogique général", lignes: 2 },
  { cle: "sous_objectifs", libelle: "Sous-objectifs opérationnels (un par ligne)", lignes: 4 },
  { cle: "methodes", libelle: "Méthodes et activités", lignes: 4 },
  { cle: "contenus", libelle: "Contenus abordés", lignes: 4 },
  { cle: "ressources", libelle: "Ressources et moyens", lignes: 2 },
  { cle: "evaluation", libelle: "Suivi et évaluation", lignes: 2 },
];

const ACTIONS = {
  reformuler: "Reformuler (plus clair, même fond)",
  activites: "Rendre plus actif (plus d’activités)",
  detailler: "Détailler les contenus",
  libre: "Consigne libre",
} as const;

const champ = "w-full rounded-xl border border-gris bg-white px-3 py-2 text-sm";
const bouton = "rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50";

/** Déroulé consultable séquence par séquence, modifiable à la main ou avec l'IA. */
export function DerouleInteractif({ id, deroule, peutModifier, ia }: { id: string; deroule: Deroule; peutModifier: boolean; ia: boolean }) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  return (
    <div className="space-y-6">
      <ObjectifStrategique id={id} valeur={deroule.objectif_strategique} peutModifier={peutModifier} />
      {deroule.blocs.map((b, i) => {
        const total = b.lignes.reduce((s, l) => s + (l.duree_heures || 0), 0);
        return (
          <section key={i} className="overflow-hidden rounded-2xl verre shadow-sm">
            <header className="flex flex-wrap items-center gap-3 bg-gradient-to-r from-nuit to-bleu px-5 py-3 text-white">
              <h2 className="flex-1 text-lg font-extrabold">{b.titre}</h2>
              <span className="text-sm text-white/80">{b.lignes.length} séquence{b.lignes.length > 1 ? "s" : ""}{total ? ` · ${nombre(total)} h` : ""}</span>
            </header>
            <ol className="divide-y divide-gris/70">
              {b.lignes.map((l, k) => {
                const cle = `${i}-${k}`;
                return (
                  <Sequence
                    key={`${cle}-${l.objectif_general}`}
                    id={id} bloc={i} ligne={k} l={l} ouverte={ouverte === cle}
                    basculer={() => setOuverte(ouverte === cle ? null : cle)}
                    peutModifier={peutModifier} ia={ia} seule={b.lignes.length === 1}
                  />
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

function ObjectifStrategique({ id, valeur, peutModifier }: { id: string; valeur: string; peutModifier: boolean }) {
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState(valeur);
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState("");
  const router = useRouter();
  return (
    <div className="rounded-2xl verre p-5">
      <div className="flex flex-wrap items-start gap-3">
        <p className="flex-1"><span className="font-semibold">Objectif de la formation (stratégique) :</span> {!edition && valeur}</p>
        {peutModifier && !edition && (
          <button type="button" onClick={() => { setTexte(valeur); setEdition(true); }} className={`${bouton} text-bleu hover:bg-creme`}>✎ Modifier l’objectif</button>
        )}
      </div>
      {edition && (
        <div className="mt-2 space-y-2">
          <textarea aria-label="Objectif stratégique" value={texte} onChange={(e) => setTexte(e.target.value)} rows={2} className={champ} />
          <div className="flex gap-2">
            <button
              type="button" disabled={enCours || texte.trim().length < 5}
              onClick={() => demarrer(async () => {
                const r = await modifierDeroule(id, { op: "objectif", valeur: texte });
                if (r.erreur) setErreur(r.erreur); else { setEdition(false); router.refresh(); }
              })}
              className={`${bouton} bg-bleu text-white`}
            >{enCours ? "Enregistrement…" : "Enregistrer"}</button>
            <button type="button" onClick={() => setEdition(false)} className={`${bouton} text-texte`}>Annuler</button>
          </div>
          {erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce">{erreur}</p>}
        </div>
      )}
    </div>
  );
}

function Sequence({ id, bloc, ligne, l, ouverte, basculer, peutModifier, ia, seule }: {
  id: string; bloc: number; ligne: number; l: LigneDeroule; ouverte: boolean; basculer: () => void; peutModifier: boolean; ia: boolean; seule: boolean;
}) {
  const [mode, setMode] = useState<"lecture" | "edition" | "ia">("lecture");
  const [brouillon, setBrouillon] = useState<LigneDeroule>(l);
  const [action, setAction] = useState<keyof typeof ACTIONS>("reformuler");
  const [precision, setPrecision] = useState("");
  const [proposition, setProposition] = useState<{ ligne: LigneDeroule; explication: string } | null>(null);
  const [erreur, setErreur] = useState("");
  const [enCours, demarrer] = useTransition();
  const router = useRouter();

  const enregistrer = (valeur: LigneDeroule) => demarrer(async () => {
    setErreur("");
    const r = await modifierDeroule(id, { op: "remplacer", bloc, ligne, valeur });
    if (r.erreur) setErreur(r.erreur);
    else { setMode("lecture"); setProposition(null); router.refresh(); }
  });

  return (
    <li className={ouverte ? "bg-creme/40" : ""}>
      <button
        type="button" onClick={basculer} aria-expanded={ouverte}
        className="flex w-full items-start gap-4 px-5 py-3 text-left hover:bg-creme/60"
      >
        <span className="w-28 shrink-0 text-sm">
          <span className="block font-bold text-bleu">{l.horaire || "—"}</span>
          {l.duree_heures ? <span className="text-xs text-texte">{nombre(l.duree_heures)} h</span> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-nuit">{l.objectif_general}</span>
          {!ouverte && l.methodes && <span className="mt-0.5 block truncate text-sm text-texte">{l.methodes.split("\n")[0]}</span>}
        </span>
        <span aria-hidden="true" className={`mt-1 text-bleu transition-transform ${ouverte ? "rotate-90" : ""}`}>›</span>
      </button>

      {ouverte && (
        <div className="animate-apparition px-5 pb-5">
          {mode === "lecture" && !proposition && (
            <>
              <dl className="grid gap-3 md:grid-cols-2">
                {CHAMPS.slice(1).map((c) => (
                  <div key={c.cle} className="rounded-xl bg-white p-3 ring-1 ring-gris/70">
                    <dt className="text-xs font-bold uppercase tracking-wide text-texte">{c.libelle.replace(" (un par ligne)", "")}</dt>
                    <dd className="mt-1 whitespace-pre-line text-sm">{String(l[c.cle] || "—")}</dd>
                  </div>
                ))}
              </dl>
              {peutModifier && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setBrouillon(l); setMode("edition"); }} className={`${bouton} border-2 border-bleu text-bleu hover:bg-bleu hover:text-white`}>✎ Taper moi-même</button>
                  <button type="button" disabled={!ia} title={ia ? undefined : "Clé ANTHROPIC_API_KEY non configurée"} onClick={() => setMode("ia")} className={`${bouton} bouton-ia text-white`}>✦ Reformuler avec l’IA</button>
                  <span className="flex-1" />
                  <button
                    type="button" disabled={enCours}
                    onClick={() => demarrer(async () => { const r = await modifierDeroule(id, { op: "ajouter", bloc, apres: ligne }); if (r.erreur) setErreur(r.erreur); else router.refresh(); })}
                    className={`${bouton} text-bleu hover:bg-white`}
                  >+ Ajouter une séquence après</button>
                  {!seule && (
                    <button
                      type="button" disabled={enCours}
                      onClick={() => {
                        if (!confirm("Supprimer cette séquence du déroulé ?")) return;
                        demarrer(async () => { const r = await modifierDeroule(id, { op: "supprimer", bloc, ligne }); if (r.erreur) setErreur(r.erreur); else router.refresh(); });
                      }}
                      className={`${bouton} text-framboise-fonce hover:bg-white`}
                    >Supprimer</button>
                  )}
                </div>
              )}
            </>
          )}

          {mode === "edition" && (
            <form
              aria-label="Modifier la séquence"
              onSubmit={(e) => { e.preventDefault(); enregistrer(brouillon); }}
              className="grid gap-3 md:grid-cols-2"
            >
              <label className="flex flex-col gap-1 text-sm font-semibold">Horaire
                <input value={brouillon.horaire} onChange={(e) => setBrouillon({ ...brouillon, horaire: e.target.value })} className={champ} placeholder="09h00 - 10h30" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">Durée (heures)
                <input type="number" step="0.25" min="0" value={brouillon.duree_heures} onChange={(e) => setBrouillon({ ...brouillon, duree_heures: Number(e.target.value) })} className={champ} />
              </label>
              {CHAMPS.map((c) => (
                <label key={c.cle} className={`flex flex-col gap-1 text-sm font-semibold ${c.cle === "objectif_general" ? "md:col-span-2" : ""}`}>{c.libelle}
                  <textarea rows={c.lignes} value={String(brouillon[c.cle])} onChange={(e) => setBrouillon({ ...brouillon, [c.cle]: e.target.value })} className={`${champ} font-normal`} />
                </label>
              ))}
              <div className="flex gap-2 md:col-span-2">
                <button disabled={enCours} className={`${bouton} bg-bleu text-white`}>{enCours ? "Enregistrement…" : "Enregistrer la séquence"}</button>
                <button type="button" onClick={() => setMode("lecture")} className={`${bouton} text-texte`}>Annuler</button>
              </div>
            </form>
          )}

          {mode === "ia" && !proposition && (
            <form
              aria-label="Reformuler la séquence avec l’IA"
              onSubmit={(e) => {
                e.preventDefault();
                setErreur("");
                demarrer(async () => {
                  const r = await proposerSequence(id, bloc, ligne, action, precision);
                  if (r.erreur || !r.proposition) setErreur(r.erreur ?? "Aucune proposition.");
                  else { setProposition({ ligne: r.proposition, explication: r.explication ?? "" }); setMode("lecture"); }
                });
              }}
              className="grid gap-2 rounded-xl bg-white p-4 ring-1 ring-gris md:grid-cols-[auto_1fr_auto] md:items-end"
            >
              <label className="flex flex-col gap-1 text-sm font-semibold">Ce que l’IA doit faire
                <select value={action} onChange={(e) => setAction(e.target.value as keyof typeof ACTIONS)} className={champ}>
                  {Object.entries(ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">Précision (facultative)
                <input value={precision} onChange={(e) => setPrecision(e.target.value)} className={champ} placeholder="Ex. : ajouter une mise en situation en binôme" />
              </label>
              <div className="flex gap-2">
                <button disabled={enCours} className={`${bouton} bouton-ia text-white`}>{enCours ? "L’IA rédige…" : "Proposer une version"}</button>
                <button type="button" onClick={() => setMode("lecture")} className={`${bouton} text-texte`}>Fermer</button>
              </div>
            </form>
          )}

          {proposition && (
            <div className="space-y-3 rounded-xl border-l-8 border-framboise bg-white p-4" data-testid="proposition-sequence">
              <p className="font-extrabold">Proposition de l’IA</p>
              {proposition.explication && <p className="text-sm">{proposition.explication}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {CHAMPS.map((c) => (
                  <div key={c.cle} className="rounded-lg bg-creme/60 p-3 text-sm">
                    <p className="text-xs font-bold uppercase tracking-wide text-texte">{c.libelle.replace(" (un par ligne)", "")}</p>
                    {String(l[c.cle]) !== String(proposition.ligne[c.cle]) && <p className="mt-1 whitespace-pre-line text-texte line-through decoration-framboise/60">{String(l[c.cle])}</p>}
                    <p className="mt-1 whitespace-pre-line font-medium">{String(proposition.ligne[c.cle])}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={enCours} onClick={() => enregistrer(proposition.ligne)} className={`${bouton} bg-bleu text-white`}>Accepter</button>
                <button type="button" onClick={() => { setBrouillon(proposition.ligne); setProposition(null); setMode("edition"); }} className={`${bouton} border-2 border-bleu text-bleu`}>Modifier avant d’accepter</button>
                <button type="button" onClick={() => setProposition(null)} className={`${bouton} text-framboise-fonce`}>Refuser</button>
              </div>
            </div>
          )}
          {erreur && <p role="alert" className="mt-2 text-sm font-semibold text-framboise-fonce">{erreur}</p>}
        </div>
      )}
    </li>
  );
}
