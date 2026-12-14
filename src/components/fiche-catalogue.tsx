import type { Fiche } from "@/lib/fiche/schema";
import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION, libelleDuree } from "@/lib/fiche/regles";

export type CouleursFamille = {
  couleur_bandeau: string;
  couleur_titre: string;
  couleur_cartouche: string;
  couleur_ref: string;
  couleur_plus: string;
};

export type Mentions = {
  contact: string;
  referente_handicap: string;
  contact_handicap: string;
  nda: string;
  nda_mention: string;
};

type Props = {
  fiche: Fiche;
  reference: string | null;
  sousThematique: string;
  couleurs: CouleursFamille;
  mentions: Mentions;
  numeroPage?: number;
};

const NUIT = "#162259";
const FRAMBOISE = "#eb63a0";
const TEXTE = "#3a4468";
const CREME = "#fbf4ee";

/**
 * Fiche au format du catalogue 2027 : page A4 (794 × 1123 px à 96 dpi), bandeau à la
 * couleur de la famille, colonne crème à gauche, programme à droite. Le même rendu sert
 * à l'écran, à l'impression et à l'export PDF.
 */
export function FicheCatalogue({ fiche, reference, sousThematique, couleurs, mentions, numeroPage }: Props) {
  const bandeauClair = couleurs.couleur_titre.toLowerCase() !== "#ffffff";
  const texteBandeau = couleurs.couleur_titre;
  const texteCartouche = bandeauClair ? NUIT : "#6a2b62";

  return (
    <article
      data-testid="fiche-catalogue"
      className="fiche-catalogue relative mx-auto flex flex-col bg-white text-[12.5px] leading-[1.35]"
      style={{ width: 794, minHeight: 1123, color: TEXTE, fontFamily: "'Kumbh Sans', sans-serif" }}
    >
      {/* Bandeau */}
      <header style={{ background: couleurs.couleur_bandeau, color: texteBandeau }} className="px-10 pt-6 pb-5">
        <p className="text-[12px] font-extrabold tracking-wide uppercase">{sousThematique}</p>
        <div className="mt-2 flex items-stretch gap-4">
          <div className="flex-1 border-t pt-3" style={{ borderColor: texteBandeau }}>
            <h1 className="text-[27px] leading-[1.12] font-extrabold" data-testid="fiche-titre">{fiche.titre}</h1>
          </div>
          <div
            className="w-[108px] shrink-0 px-2 py-2 text-center text-[11.5px] leading-tight"
            style={{ background: couleurs.couleur_cartouche, color: texteCartouche }}
          >
            <p className="uppercase">Durée</p>
            <p className="font-extrabold">{libelleDuree(fiche.duree_jours)}</p>
            <p className="mt-1.5 uppercase">Modalité</p>
            <p className="font-extrabold">{fiche.modalite}</p>
          </div>
          <div
            className="flex w-[88px] shrink-0 flex-col justify-center px-2 text-center text-white"
            style={{ background: couleurs.couleur_ref }}
          >
            <p className="text-[11px] uppercase">Réf. :</p>
            <p className="text-[15px] font-extrabold" data-testid="fiche-ref">{reference ?? "à attribuer"}</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-[1fr_1.35fr] gap-6">
          <div className="flex gap-3">
            <IconePublic couleur={texteBandeau} />
            <div>
              <p className="uppercase">Public cible</p>
              <p className="font-extrabold">{fiche.public_cible}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <IconeCible couleur={texteBandeau} />
            <div>
              <p className="uppercase">Objectif général</p>
              <p className="font-extrabold">{fiche.objectif_general}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Corps */}
      <div className="grid flex-1 grid-cols-[300px_1fr]">
        <aside className="flex flex-col" style={{ background: CREME }}>
          <div className="space-y-5 px-8 pt-6 pb-6">
            <Bloc titre="Objectifs pédagogiques">
              <p className="font-extrabold" style={{ color: NUIT }}>{INTRO_OBJECTIFS}</p>
              <Puces elements={fiche.objectifs} />
            </Bloc>
            <Bloc titre="Prérequis">
              <Puces elements={fiche.prerequis} />
            </Bloc>
            <Bloc titre="Méthodes et moyens pédagogiques">
              <p className="font-extrabold" style={{ color: NUIT }}>{INTRO_METHODES}</p>
              <Puces elements={fiche.methodes} />
            </Bloc>
            {fiche.plateau_technique.necessaire && fiche.plateau_technique.mention && (
              <p className="text-[11.5px] italic">{fiche.plateau_technique.mention}</p>
            )}
          </div>
          <div className="relative mt-auto rounded-tr-[48px] px-8 pt-5 pb-12 text-white" style={{ background: couleurs.couleur_plus }}>
            <p className="uppercase">Les +</p>
            <div className="mt-1 space-y-1 font-extrabold">
              {fiche.les_plus.map((p) => <p key={p}>{p}</p>)}
            </div>
            {numeroPage !== undefined && (
              <span className="absolute bottom-3 left-8 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold" style={{ background: "#6a2b62" }}>
                {numeroPage}
              </span>
            )}
          </div>
        </aside>

        <section className="flex flex-col px-8 pt-6 pb-4">
          <h2 className="font-semibold uppercase" style={{ color: FRAMBOISE }}>Programme</h2>
          <div className="mt-3 space-y-3.5">
            {fiche.programme.map((s) => (
              <div key={s.titre}>
                <h3 className="font-extrabold uppercase" style={{ color: NUIT }}>{s.titre}</h3>
                {s.intro && <p>{s.intro}</p>}
                {s.points.length > 0 && (
                  <ul className="mt-0.5">
                    {s.points.map((p, i) => (
                      <li key={i} className="flex gap-1.5">
                        <span style={{ color: FRAMBOISE }}>•</span>
                        <span>
                          {p.label && <strong style={{ color: NUIT }}>{p.label} : </strong>}
                          {p.texte}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="mt-6 font-extrabold uppercase" style={{ color: NUIT }}>{LIGNE_EVALUATION}</p>
          <footer className="mt-auto pt-6 text-[10.5px]" style={{ color: NUIT }}>
            <p className="font-extrabold">{mentions.contact}</p>
            <p className="mt-1 text-[9px] leading-snug" style={{ color: TEXTE }}>
              Accessibilité : référente handicap {mentions.referente_handicap} ({mentions.contact_handicap}). NDA {mentions.nda}. {mentions.nda_mention}.
            </p>
          </footer>
        </section>
      </div>
    </article>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-1 font-semibold uppercase" style={{ color: FRAMBOISE }}>{titre}</h2>
      {children}
    </div>
  );
}

function Puces({ elements }: { elements: string[] }) {
  return (
    <ul>
      {elements.map((e) => (
        <li key={e} className="flex gap-1.5">
          <span style={{ color: FRAMBOISE }}>•</span>
          <span>{e}</span>
        </li>
      ))}
    </ul>
  );
}

function IconePublic({ couleur }: { couleur: string }) {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke={couleur} strokeWidth="1.6" aria-hidden className="shrink-0">
      <circle cx="11" cy="11" r="4.5" />
      <circle cx="22" cy="12" r="3.5" />
      <path d="M3 25c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5M17.5 19c1.2-.9 2.8-1.5 4.5-1.5 3.6 0 6.5 2.5 6.5 6" />
    </svg>
  );
}

function IconeCible({ couleur }: { couleur: string }) {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke={couleur} strokeWidth="1.6" aria-hidden className="shrink-0">
      <circle cx="15" cy="17" r="11" />
      <circle cx="15" cy="17" r="6.5" />
      <circle cx="15" cy="17" r="2" />
      <path d="M15 17 27 5M23 5h4v4" />
    </svg>
  );
}
