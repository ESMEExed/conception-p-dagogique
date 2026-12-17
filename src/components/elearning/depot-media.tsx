"use client";
import { useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enregistrerMedia, preparerDepotMedia, retirerMedia } from "@/app/(app)/elearning/controle-actions";
import { TAILLE_MAX_MEDIA, TYPES_MEDIA } from "@/lib/elearning/medias";
import type { Etat } from "@/app/(app)/elearning/actions";
import { Message } from "./commun";
import { boutonSecondaire } from "./styles";

function envoyer(url: string, f: File, progression: (p: number) => void): Promise<void> {
  return new Promise((ok, ko) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", f.type);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = (e) => e.lengthComputable && progression(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? ok() : ko(new Error("Envoi refusé.")));
    xhr.onerror = () => ko(new Error("Envoi interrompu (réseau)."));
    xhr.send(f);
  });
}

/**
 * Emplacement du média réel (vidéo ou audio) d'un écran « média ». Tant qu'aucun fichier n'est
 * déposé, l'apprenant lit le script sous forme de transcription : rien ne prétend qu'un média existe.
 */
export function DepotMedia({ id, ecranId, fichier }: { id: string; ecranId: string; fichier: string }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const ident = useId();
  const [progres, setProgres] = useState<number | null>(null);
  const [etat, setEtat] = useState<Etat>();
  const [enCours, demarrer] = useTransition();

  async function deposer(f: File) {
    setEtat(undefined);
    if (!TYPES_MEDIA[f.type]) return setEtat({ erreur: "Format non accepté : MP4 ou WebM pour une vidéo, MP3, M4A, OGG ou WAV pour un audio." });
    if (f.size > TAILLE_MAX_MEDIA) return setEtat({ erreur: "Fichier trop lourd : 50 Mo au plus." });
    const p = await preparerDepotMedia(id, ecranId, f.name, f.type, f.size);
    if (p.erreur || !p.url || !p.fichier) return setEtat({ erreur: p.erreur ?? "Dépôt impossible." });
    try {
      setProgres(0);
      await envoyer(p.url, f, setProgres);
    } catch (e) {
      setProgres(null);
      return setEtat({ erreur: (e as Error).message });
    }
    setProgres(null);
    setEtat(await enregistrerMedia(id, ecranId, p.fichier));
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-gris bg-white p-3">
      <h4 className="text-sm font-extrabold">Fichier du média</h4>
      <p className="mt-1 text-xs text-texte">
        {fichier ? <>Déposé : <code className="rounded bg-gris/40 px-1">{fichier}</code></> : "Aucun fichier : l’apprenant lit la transcription. Déposez la vidéo ou l’audio une fois tournés."}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label htmlFor={ident} className="sr-only">Choisir le fichier vidéo ou audio</label>
        <input
          ref={champ}
          id={ident}
          type="file"
          accept={Object.keys(TYPES_MEDIA).join(",")}
          className="text-sm"
          disabled={enCours || progres !== null}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) demarrer(() => deposer(f));
            e.target.value = "";
          }}
        />
        {fichier && (
          <button
            type="button"
            className={`${boutonSecondaire} text-sm`}
            disabled={enCours}
            onClick={() => {
              if (!window.confirm("Retirer le fichier ? L’apprenant lira la transcription.")) return;
              demarrer(async () => { setEtat(await retirerMedia(id, ecranId)); router.refresh(); });
            }}
          >
            Retirer le fichier
          </button>
        )}
      </div>
      {progres !== null && (
        <progress className="mt-2 w-full" max={1} value={progres} aria-label="Envoi du média">{Math.round(progres * 100)} %</progress>
      )}
      <p className="mt-1 text-xs text-texte">MP4 ou WebM (vidéo), MP3, M4A, OGG ou WAV (audio), 50 Mo au plus. Les sous-titres viennent du découpage horodaté.</p>
      <Message etat={etat} />
    </div>
  );
}
