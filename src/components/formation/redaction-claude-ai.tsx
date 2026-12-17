"use client";
import Link from "next/link";
import { useState } from "react";
import { LIBELLES_MODE, MODES_SOURCE, type ModeSource } from "@/lib/livrables/modes";

/**
 * Deuxième façon de rédiger, avec l'abonnement Claude de l'utilisateur : la demande à copier
 * dans claude.ai (connecteur ESME Forge). Claude y rédige, puis renvoie chaque partie à Forge.
 */
export function RedactionClaudeAi({ reference, rubrique, sources }: {
  reference: string; rubrique: "support" | "exercices"; sources: { id: string; nom: string }[];
}) {
  const [fichier, setFichier] = useState("");
  const [mode, setMode] = useState<ModeSource>("reprise");
  const [copie, setCopie] = useState(false);
  const source = sources.find((s) => s.id === fichier);
  const quoi = rubrique === "support" ? "le support de cours puis la fiche mémo" : "les exercices";
  const demande = [
    `Avec le connecteur ESME Forge, rédige ${quoi} de la formation ${reference}.`,
    source ? `Pars du fichier déposé « ${source.nom} » (fichier_id ${source.id}), mode « ${mode} » : ${LIBELLES_MODE[mode].toLowerCase()}.` : "",
    "Commence par preparer_redaction_livrable, rédige chaque partie en suivant les règles ESME et la consigne renvoyées, puis enregistre-la avec enregistrer_partie_livrable avant de passer à la suivante.",
  ].filter(Boolean).join(" ");

  return (
    <section className="verre bord-lumineux rounded-2xl p-6" aria-labelledby="titre-claude-ai">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-bleu to-prune text-lg text-white shadow-md shadow-bleu/30" aria-hidden="true">✦</span>
        <div className="min-w-0 flex-1">
          <h2 id="titre-claude-ai" className="text-lg font-extrabold text-nuit">Ou rédiger avec mon abonnement Claude (claude.ai)</h2>
          <p className="text-sm text-texte">Sans frais d’API : Claude rédige dans votre conversation, Forge fabrique les fichiers au graphisme ESME.</p>
        </div>
      </div>
      <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm">
        <li>Une seule fois : ajoutez le connecteur ESME Forge dans claude.ai (<Link href="/acces-claude" className="font-bold text-bleu underline-offset-2 hover:underline">voir comment</Link>).</li>
        <li>Copiez la demande ci-dessous et collez-la dans une conversation claude.ai.</li>
        <li>Suivez la rédaction dans claude.ai ; chaque partie apparaît ici dès qu’elle est enregistrée.</li>
      </ol>
      {rubrique === "support" && sources.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">Point de départ
            <select value={fichier} onChange={(e) => setFichier(e.target.value)} className="rounded-xl border border-gris bg-white px-3 py-2 font-normal">
              <option value="">Le déroulé (sans document)</option>
              {sources.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
            </select>
          </label>
          {source && (
            <label className="flex flex-col gap-1 text-sm font-semibold">Traitement
              <select value={mode} onChange={(e) => setMode(e.target.value as ModeSource)} className="rounded-xl border border-gris bg-white px-3 py-2 font-normal">
                {MODES_SOURCE.map((m) => <option key={m} value={m}>{LIBELLES_MODE[m]}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="mt-4 rounded-xl border border-bleu/20 bg-white/80 p-4">
        <p className="text-sm text-nuit" data-testid="demande-claude-ai">{demande}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { void navigator.clipboard?.writeText(demande); setCopie(true); setTimeout(() => setCopie(false), 2500); }}
            className="rounded-xl bg-bleu px-4 py-2 text-sm font-bold text-white hover:bg-nuit"
          >
            {copie ? "Demande copiée ✓" : "Copier la demande"}
          </button>
          <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-gris bg-white px-4 py-2 text-sm font-bold text-nuit hover:border-bleu">
            Ouvrir claude.ai ↗
          </a>
        </div>
      </div>
      <p className="mt-3 text-xs text-texte">
        Votre abonnement a des limites d’utilisation : un long support (plusieurs jours de formation) peut en consommer une bonne partie. Le bouton « Générer » (clé API) reste disponible.
      </p>
    </section>
  );
}
