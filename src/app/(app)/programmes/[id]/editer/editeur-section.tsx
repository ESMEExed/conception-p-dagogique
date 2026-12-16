"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Differences } from "@/components/differences";
import {
  basculerResolu,
  commenter,
  deciderProposition,
  proposerReecriture,
  sauverSection,
  type Etat,
  type EtatProposition,
} from "../actions";

export type Commentaire = {
  id: string;
  parent_id: string | null;
  contenu: string;
  auteur: string;
  date: string;
  resolu: boolean;
};

export type Proposition = { id: string; action: string; avant: string; apres: string; explication: string };

type Props = {
  programmeId: string;
  type: string;
  sectionId: string;
  libelle: string;
  aide?: string;
  texte: string;
  maj: string;
  peutEditer: boolean;
  peutCommenter: boolean;
  iaDisponible: boolean;
  actionsIA: Record<string, string>;
  propositionEnAttente: Proposition | null;
  commentaires: Commentaire[];
  /** Rubrique ouverte d’emblée depuis la fiche : à la main ou avec l’IA. */
  ouvrirEn?: "edition" | "ia";
};

const bouton = "rounded-xl px-4 py-2 text-sm font-bold disabled:opacity-50";
const champ = "w-full rounded-xl border border-gris bg-white px-3 py-2";

export function EditeurSection(p: Props) {
  const [mode, setMode] = useState<"lecture" | "edition" | "ia">(p.peutEditer && p.ouvrirEn ? p.ouvrirEn : "lecture");
  const cadre = useRef<HTMLElement>(null);
  useEffect(() => {
    if (p.ouvrirEn) cadre.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [p.ouvrirEn]);
  const [brouillon, setBrouillon] = useState(p.texte);
  const [propositionRetouchee, setPropositionRetouchee] = useState<string | null>(null);
  const [traitees, setTraitees] = useState<string[]>([]);

  const [etatSauv, sauver, sauvEnCours] = useActionState<Etat, FormData>(async (e, f) => {
    const r = await sauverSection(e, f);
    if (r.ok) {
      setMode("lecture");
      const retouchee = f.get("proposition_id");
      if (retouchee) setTraitees((t) => [...t, String(retouchee)]);
      setPropositionRetouchee(null);
    }
    return r;
  }, {});
  const [etatIA, demander, iaEnCours] = useActionState<EtatProposition, FormData>(proposerReecriture, {});
  const [etatDecision, decider, decisionEnCours] = useActionState<Etat, FormData>(async (e, f) => {
    const r = await deciderProposition(e, f);
    if (r.ok) setTraitees((t) => [...t, String(f.get("proposition_id"))]);
    return r;
  }, {});

  const proposition = etatIA.proposition ?? p.propositionEnAttente;
  const propositionOuverte = proposition && !traitees.includes(proposition.id) ? proposition : null;
  const ouverts = p.commentaires.filter((c) => !c.resolu);

  return (
    <section ref={cadre} id={`rubrique-${p.type}`} className={`scroll-mt-24 rounded-2xl bg-white p-5 shadow-sm ${p.ouvrirEn ? "ring-2 ring-framboise/50" : ""}`} data-testid={`section-${p.type}`}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-bleu">{p.libelle}</h2>
        {p.peutEditer && mode === "lecture" && (
          <div className="flex gap-2">
            <button type="button" onClick={() => { setBrouillon(p.texte); setMode("edition"); }} className={`${bouton} border-2 border-bleu text-bleu hover:bg-bleu hover:text-white`}>
              ✎ Taper moi-même
            </button>
            <button type="button" disabled={!p.iaDisponible} title={p.iaDisponible ? undefined : "Clé ANTHROPIC_API_KEY non configurée"} onClick={() => setMode("ia")} className={`${bouton} bouton-ia text-white`}>
              ✦ Reformuler avec l’IA
            </button>
          </div>
        )}
      </header>

      {mode !== "edition" && (
        <div className="mt-3 text-[15px] leading-relaxed whitespace-pre-wrap" data-testid="texte-section">{p.texte || <em className="text-texte">Vide</em>}</div>
      )}
      {etatSauv.ok && mode === "lecture" && <p role="status" className="mt-2 text-sm text-bleu">{etatSauv.ok}</p>}

      {mode === "edition" && (
        <form action={sauver} className="mt-3 space-y-2">
          <input type="hidden" name="programme_id" value={p.programmeId} />
          <input type="hidden" name="type" value={p.type} />
          <input type="hidden" name="maj" value={propositionRetouchee ? "" : p.maj} />
          {propositionRetouchee && <input type="hidden" name="proposition_id" value={propositionRetouchee} />}
          {p.aide && <p className="text-sm text-texte">{p.aide}</p>}
          <textarea
            name="texte"
            aria-label={`Texte : ${p.libelle}`}
            value={brouillon}
            onChange={(e) => setBrouillon(e.target.value)}
            rows={Math.min(24, Math.max(4, brouillon.split("\n").length + 2))}
            className={`${champ} font-mono text-sm`}
          />
          <input name="motif" placeholder="Motif de la modification (facultatif)" className={`${champ} text-sm`} />
          {brouillon !== p.texte && (
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold text-bleu">Voir les changements</summary>
              <div className="mt-2"><Differences avant={p.texte} apres={brouillon} /></div>
            </details>
          )}
          <div className="flex gap-2">
            <button disabled={sauvEnCours} className={`${bouton} bg-bleu text-white`}>{sauvEnCours ? "Enregistrement…" : "Enregistrer"}</button>
            <button type="button" onClick={() => { setMode("lecture"); setPropositionRetouchee(null); }} className={`${bouton} text-texte`}>Annuler</button>
          </div>
          {etatSauv.erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce">{etatSauv.erreur}</p>}
        </form>
      )}

      {mode === "ia" && !propositionOuverte && (
        <form action={demander} className="mt-4 grid gap-2 rounded-xl bg-creme p-4 md:grid-cols-[auto_1fr_auto] md:items-end">
          <input type="hidden" name="programme_id" value={p.programmeId} />
          <input type="hidden" name="type" value={p.type} />
          <label className="flex flex-col gap-1 text-sm font-semibold">Ce que l’IA doit faire
            <select name="action" className={champ} defaultValue="reformuler">
              {Object.entries(p.actionsIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">Précision (facultative ; obligatoire pour « consigne libre »)
            <input name="consigne" className={champ} placeholder="Ex. : insister sur la sécurité des données industrielles" />
          </label>
          <div className="flex gap-2">
            <button disabled={iaEnCours} className={`${bouton} bg-bleu text-white`}>{iaEnCours ? "L’IA rédige…" : "Proposer une version"}</button>
            <button type="button" onClick={() => setMode("lecture")} className={`${bouton} text-texte`}>Fermer</button>
          </div>
          {etatIA.erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce md:col-span-3">{etatIA.erreur}</p>}
        </form>
      )}

      {propositionOuverte && mode !== "edition" && (
        <div className="mt-4 space-y-3 rounded-xl border-l-8 border-framboise bg-creme p-4" data-testid="proposition">
          <p className="font-extrabold text-nuit">Proposition de l’IA <span className="font-normal text-texte">({p.actionsIA[propositionOuverte.action] ?? propositionOuverte.action})</span></p>
          {propositionOuverte.explication && <p className="text-sm">{propositionOuverte.explication}</p>}
          <Differences avant={p.texte} apres={propositionOuverte.apres} />
          {p.texte !== propositionOuverte.avant && (
            <p className="text-sm font-semibold text-framboise-fonce">La section a changé depuis cette proposition : relisez les différences avant d’accepter.</p>
          )}
          {p.peutEditer && (
            <div className="flex flex-wrap gap-2">
              <form action={decider}>
                <input type="hidden" name="proposition_id" value={propositionOuverte.id} />
                <button name="decision" value="accepte" disabled={decisionEnCours} className={`${bouton} bg-bleu text-white`}>Accepter</button>
              </form>
              <button
                type="button"
                onClick={() => { setBrouillon(propositionOuverte.apres); setPropositionRetouchee(propositionOuverte.id); setMode("edition"); }}
                className={`${bouton} border-2 border-bleu text-bleu`}
              >
                Modifier avant d’accepter
              </button>
              <form action={decider}>
                <input type="hidden" name="proposition_id" value={propositionOuverte.id} />
                <button name="decision" value="refuse" disabled={decisionEnCours} className={`${bouton} text-framboise-fonce`}>Refuser</button>
              </form>
            </div>
          )}
          {etatDecision.erreur && <p role="alert" className="text-sm font-semibold text-framboise-fonce">{etatDecision.erreur}</p>}
        </div>
      )}
      {etatDecision.ok && <p role="status" className="mt-2 text-sm text-bleu">{etatDecision.ok}</p>}

      <FilCommentaires {...p} ouverts={ouverts.length} />
    </section>
  );
}

function FilCommentaires(p: Props & { ouverts: number }) {
  const [etat, action, enCours] = useActionState<Etat, FormData>(commenter, {});
  const racines = p.commentaires.filter((c) => !c.parent_id);
  const reponses = (id: string) => p.commentaires.filter((c) => c.parent_id === id);
  return (
    <details className="mt-4 border-t border-gris pt-3" open={p.ouverts > 0}>
      <summary className="cursor-pointer text-sm font-semibold text-bleu">
        Commentaires {p.commentaires.length > 0 && `(${p.ouverts} ouvert${p.ouverts > 1 ? "s" : ""} sur ${racines.length})`}
      </summary>
      <ul className="mt-2 space-y-2">
        {racines.map((c) => (
          <li key={c.id} className={`rounded-xl p-3 text-sm ${c.resolu ? "bg-gris/30 text-texte" : "bg-sable/60"}`}>
            <MessageCommentaire c={c} />
            {reponses(c.id).map((r) => (
              <div key={r.id} className="mt-2 ml-4 border-l-2 border-framboise pl-3"><MessageCommentaire c={r} /></div>
            ))}
            {p.peutCommenter && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <form action={action} className="flex flex-1 gap-2">
                  <input type="hidden" name="programme_id" value={p.programmeId} />
                  <input type="hidden" name="section_id" value={p.sectionId} />
                  <input type="hidden" name="parent_id" value={c.id} />
                  <input name="contenu" placeholder="Répondre…" className="min-w-0 flex-1 rounded-lg border border-gris bg-white px-2 py-1" />
                </form>
                <form action={basculerResolu}>
                  <input type="hidden" name="programme_id" value={p.programmeId} />
                  <input type="hidden" name="commentaire_id" value={c.id} />
                  <input type="hidden" name="resolu" value={c.resolu ? "0" : "1"} />
                  <button className="text-xs font-bold text-bleu underline">{c.resolu ? "Rouvrir" : "Marquer résolu"}</button>
                </form>
              </div>
            )}
          </li>
        ))}
      </ul>
      {p.peutCommenter && (
        <form action={action} className="mt-2 flex gap-2">
          <input type="hidden" name="programme_id" value={p.programmeId} />
          <input type="hidden" name="section_id" value={p.sectionId} />
          <input name="contenu" aria-label={`Commenter : ${p.libelle}`} placeholder="Ajouter un commentaire sur cette section…" className="min-w-0 flex-1 rounded-xl border border-gris px-3 py-1.5 text-sm" />
          <button disabled={enCours} className={`${bouton} bg-nuit text-white`}>Commenter</button>
        </form>
      )}
      {etat.erreur && <p role="alert" className="mt-1 text-sm text-framboise-fonce">{etat.erreur}</p>}
    </details>
  );
}

function MessageCommentaire({ c }: { c: Commentaire }) {
  return (
    <div>
      <p className="text-xs"><strong>{c.auteur}</strong> · {c.date}{c.resolu && " · résolu"}</p>
      <p className="whitespace-pre-wrap">{c.contenu}</p>
    </div>
  );
}
