"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enregistrerDepot, marquerFinal, preparerDepot, supprimerFichier } from "@/app/(app)/programmes/[id]/livrables-actions";
import { Visionneuse } from "@/components/visionneuse";
import { DiaporamaFichier } from "./diaporama";

type Fichier = { id: string; nom: string; taille: number; created_at: string; final?: boolean };
type Rubrique = "fiche" | "deroule" | "support" | "exercices";

const TAILLE_MAX = 50 * 1024 * 1024;
const taille = (o: number) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`);
const icone = (nom: string) => {
  const ext = nom.split(".").pop()?.toLowerCase() ?? "";
  if (["ppt", "pptx", "odp"].includes(ext)) return ["P", "bg-framboise"];
  if (["doc", "docx", "odt"].includes(ext)) return ["W", "bg-bleu"];
  if (["xls", "xlsx", "ods"].includes(ext)) return ["X", "bg-prune"];
  if (ext === "pdf") return ["PDF", "bg-nuit"];
  return [ext.toUpperCase().slice(0, 3) || "?", "bg-lilas"];
};

/** Envoie un fichier directement au stockage, avec suivi de progression. */
function envoyer(url: string, f: File, progression: (p: number) => void): Promise<void> {
  return new Promise((ok, ko) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (e) => e.lengthComputable && progression(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? ok() : ko(new Error("Envoi refusé.")));
    xhr.onerror = () => ko(new Error("Envoi interrompu (réseau)."));
    xhr.send(f);
  });
}

/**
 * Fichiers déposés dans une rubrique (votre propre support, un déroulé retravaillé…) :
 * glisser-déposer ou choix du fichier, barre de progression, téléchargement et suppression.
 */
export function DepotFichiers({ id, rubrique, fichiers, peutDeposer, peutSupprimer, titre = "Vos fichiers", aide, peutMarquerFinal = false }: {
  id: string; rubrique: Rubrique; fichiers: Fichier[]; peutDeposer: boolean; peutSupprimer: boolean; titre?: string; aide?: string;
  /** Permet de désigner un fichier comme version finale de la rubrique (déposée telle quelle). */
  peutMarquerFinal?: boolean;
}) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const [envois, setEnvois] = useState<{ nom: string; p: number }[]>([]);
  const [message, setMessage] = useState<{ ton: "ok" | "erreur"; texte: string } | null>(null);
  const [, demarrer] = useTransition();

  async function deposer(liste: FileList | File[]) {
    setMessage(null);
    for (const f of Array.from(liste)) {
      if (f.size > TAILLE_MAX) { setMessage({ ton: "erreur", texte: `« ${f.name} » dépasse 50 Mo.` }); continue; }
      setEnvois((e) => [...e, { nom: f.name, p: 0 }]);
      try {
        const prep = await preparerDepot(id, rubrique, f.name);
        if (prep.erreur || !prep.url || !prep.chemin) throw new Error(prep.erreur ?? "Dépôt impossible.");
        await envoyer(prep.url, f, (p) => setEnvois((e) => e.map((x) => (x.nom === f.name ? { ...x, p } : x))));
        const r = await enregistrerDepot(id, rubrique, prep.chemin, f.name, f.type);
        if (r.erreur) throw new Error(r.erreur);
        setMessage({ ton: "ok", texte: `« ${f.name} » est déposé.` });
      } catch (e) {
        setMessage({ ton: "erreur", texte: e instanceof Error ? e.message : "Dépôt impossible." });
      } finally {
        setEnvois((e) => e.filter((x) => x.nom !== f.name));
      }
    }
    router.refresh();
  }

  return (
    <section aria-labelledby={`depot-${rubrique}`}>
      <h2 id={`depot-${rubrique}`} className="text-lg font-extrabold text-bleu">{titre}</h2>
      {aide && <p className="mt-1 text-sm text-texte">{aide}</p>}
      {peutDeposer && (
        <div
          onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); void deposer(e.dataTransfer.files); }}
          className={`mt-3 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-7 text-center ${
            survol ? "scale-[1.01] border-framboise bg-rose/20" : "border-gris bg-creme/60 hover:border-bleu"
          } transition`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className={`h-8 w-8 fill-none stroke-2 ${survol ? "stroke-framboise" : "stroke-bleu"}`}><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" /></svg>
          <p className="font-semibold">Glissez vos fichiers ici</p>
          <p className="text-sm text-texte">PowerPoint, Word, PDF, notes (.txt, .md), images… 50 Mo au plus</p>
          <button type="button" onClick={() => champ.current?.click()} className="mt-1 rounded-xl bg-bleu px-5 py-2 text-sm font-bold text-white hover:bg-nuit">
            Choisir un fichier
          </button>
          <input ref={champ} type="file" multiple className="sr-only" aria-label={`Déposer un fichier – ${titre}`} onChange={(e) => e.target.files && void deposer(e.target.files)} />
        </div>
      )}
      {envois.map((e) => (
        <div key={e.nom} className="mt-3 rounded-xl bg-white p-3 shadow-sm">
          <p className="truncate text-sm font-semibold">{e.nom}</p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gris/60"><div className="barre-ia h-full" style={{ width: `${Math.max(5, e.p * 100)}%` }} /></div>
        </div>
      ))}
      {message && <p role={message.ton === "erreur" ? "alert" : "status"} className={`mt-3 text-sm font-semibold ${message.ton === "erreur" ? "text-framboise-fonce" : "text-bleu"}`}>{message.texte}</p>}
      <ul className="mt-3 space-y-2">
        {fichiers.map((f) => {
          const [lettre, fond] = icone(f.nom);
          return (
            <li key={f.id} className={`group rounded-xl bg-white p-3 shadow-sm hover:shadow-md ${f.final ? "ring-2 ring-framboise" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg text-xs font-extrabold text-white ${fond}`} aria-hidden="true">{lettre}</span>
                <div className="min-w-0 flex-1">
                  <a href={`/api/programmes/${id}/fichiers/${f.id}`} className="block break-words font-semibold leading-snug text-nuit hover:text-bleu hover:underline">{f.nom}</a>
                  <p className="text-xs text-texte">{taille(f.taille)} · déposé le {new Date(f.created_at).toLocaleDateString("fr-FR")}</p>
                  {f.final && <p className="mt-0.5 text-xs font-bold text-framboise-fonce">★ Version finale</p>}
                </div>
              </div>
              <div className="mt-2 flex items-center justify-end gap-1">
                <ApercuFichier id={id} f={f} />
                <a href={`/api/programmes/${id}/fichiers/${f.id}`} className="shrink-0 rounded-lg border-2 border-bleu px-3 py-1 text-sm font-bold text-bleu hover:bg-bleu hover:text-white">Télécharger</a>
                {peutMarquerFinal && (
                  <button
                    type="button"
                    aria-pressed={Boolean(f.final)}
                    title={f.final ? "Retirer « version finale »" : "Marquer comme version finale (déjà au format ESME et complète)"}
                    aria-label={f.final ? `Retirer « version finale » pour ${f.nom}` : `Marquer ${f.nom} comme version finale`}
                    onClick={() => demarrer(async () => { const r = await marquerFinal(id, f.id, !f.final); if (r.erreur) setMessage({ ton: "erreur", texte: r.erreur }); router.refresh(); })}
                    className={`rounded-full px-2 py-1 text-lg leading-none transition-transform hover:scale-110 ${f.final ? "text-framboise" : "text-gris hover:text-framboise"}`}
                  >
                    ★
                  </button>
                )}
                {peutSupprimer && (
                  <button
                    type="button"
                    aria-label={`Supprimer ${f.nom}`}
                    onClick={() => confirm(`Supprimer « ${f.nom} » ?`) && demarrer(async () => { const r = await supprimerFichier(id, f.id); if (r.erreur) setMessage({ ton: "erreur", texte: r.erreur }); router.refresh(); })}
                    className="rounded-full px-2 py-1 text-sm font-bold text-framboise-fonce opacity-70 hover:bg-rose/40 hover:opacity-100"
                  >
                    ✕
                  </button>
                )}
              </div>
            </li>
          );
        })}
        {!fichiers.length && <li className="text-sm text-texte">Aucun fichier déposé pour l’instant.</li>}
      </ul>
    </section>
  );
}

/** Bouton « Voir » : PDF et images affichés tels quels, PowerPoint / Word / texte en diapositives. */
function ApercuFichier({ id, f }: { id: string; f: Fichier }) {
  const ext = f.nom.split(".").pop()?.toLowerCase() ?? "";
  const url = `/api/programmes/${id}/fichiers/${f.id}`;
  const classe = "shrink-0 rounded-lg px-3 py-1 text-sm font-bold text-bleu hover:bg-bleu/10";
  if (["pdf", "png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
    return <Visionneuse libelle="Voir" titre={f.nom} src={`${url}?apercu=1`} telecharger={url} className={classe} />;
  }
  if (["pptx", "docx", "txt", "md"].includes(ext)) {
    return <Visionneuse libelle="Voir" titre={f.nom} telecharger={url} className={classe}><DiaporamaFichier url={`${url}?apercu=texte`} /></Visionneuse>;
  }
  return null;
}
