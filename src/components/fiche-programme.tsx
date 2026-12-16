import { Children, Fragment } from "react";
import { AjusteurFiche } from "@/components/ajusteur-fiche";
import type { Fiche } from "@/lib/fiche/schema";
import {
  ACCES_MODELE, EVALUATION_MODELE, INTERVENANTS_DEFAUT, SIGNATURE_MODELE, SOUS_TITRE_OBJECTIFS,
  courriel, dureeCourte, elementFiche, lieuFiche, methodesFiche, moisFiche, prerequisFiche, programmeFiche, propositionFiche,
  type ElementFiche,
} from "@/lib/fiche/presentation";
import type { Mentions } from "@/components/fiche-catalogue";

type Props = {
  fiche: Fiche;
  reference: string | null;
  mentions: Mentions;
  /** Date ISO de la dernière modification (pied du verso). */
  majLe: string;
};

const BLEU = "#16418E";
const ROSE = "#EC64A1";
const ICONES = "/fiche-prog";

/**
 * Fiche programme ESME Executive Education, recto-verso A4, reproduite au millimètre
 * d'après le modèle PowerPoint « Fiche Prog » (fiche IA 100X21) : positions en cm et
 * tailles en points relevées dans le modèle (titres 10 pt, texte 9 pt, interligne
 * 11,5 pt, puces roses), police Arial (Liberation Sans, de mêmes métriques, à défaut).
 * Même rendu à l'écran, à l'impression et dans l'export PDF.
 */
export function FicheProgramme({ fiche, reference, mentions, majLe }: Props) {
  const prerequis = prerequisFiche(fiche);
  const proposition = propositionFiche(fiche);
  const contact = courriel(mentions.contact);
  const suite = (fiche.suite_parcours ?? []).filter(Boolean);
  const modalites = [
    fiche.modalite,
    ...(fiche.plateau_technique.necessaire && fiche.plateau_technique.mention ? [fiche.plateau_technique.mention] : []),
  ];
  return (
    <div data-testid="fiche-programme" className="fiche-programme flex flex-col gap-6 print:gap-0">
      <style>{POLICE}</style>
      <AjusteurFiche />
      {/* RECTO */}
      <Page>
        <Fond haut={5.21} hauteur={24.49} gauche={0.05} />
        <Rect x={1.04} y={6.86} l={6.95} h={21.82} fond={BLEU} />
        <Rect x={8.85} y={6.86} l={11.07} h={21.82} fond="#fff" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${ICONES}/logo.svg`} alt="ESME Executive Education" style={pos(1.04, 1.04, 2.45, 3.07)} />
        <span aria-hidden style={{ ...pos(4.03, 0.73, 0, 3.7), borderLeft: `0.75pt solid ${ROSE}` }} />
        <Zone x={4.67} y={0.01} l={13.67} h={4.44} centre>
          <h1 data-testid="fiche-titre" style={{ fontSize: "20pt", lineHeight: "23pt", fontWeight: 700, marginBottom: "6pt" }}>{fiche.titre}</h1>
          <p style={{ fontSize: "12pt", lineHeight: 1.2, textTransform: "uppercase", marginTop: "2pt" }}>
            Réf : <span data-testid="fiche-ref" style={{ textTransform: "none" }}>{reference ?? "à attribuer"}</span>
          </p>
        </Zone>

        {proposition && (
          <Zone x={1.04} y={4.47} l={18.88} h={2.33} fond="#fff" marges="0.076cm 0.254cm 0.05cm">
            <Titre>Notre proposition pédagogique</Titre>
            <p style={TEXTE}>
              <b><i>{proposition.accroche}</i></b>
              {proposition.suite && <> {proposition.suite}</>}
            </p>
          </Zone>
        )}

        <Colonne x={1.26} y={7.28} l={6.51} hauteur={21.25} ecart={[0.27, 0.9]} couleur="#fff">
          <Bloc icone="public" ix={1.53} il={0.86} ih={0.67} titre="Public concerné"><Texte>{fiche.public_cible}</Texte></Bloc>
          <Bloc icone="prerequis" ix={1.52} il={0.59} ih={0.59} titre="Prérequis">
            {prerequis.length === 1 ? <Texte>{prerequis[0]}</Texte> : <Puces elements={prerequis.map((t) => ({ texte: t }))} />}
          </Bloc>
          <Bloc icone="duree" ix={1.43} il={0.71} ih={0.71} titre="Durée"><Texte gras>{dureeCourte(fiche.duree_jours)}</Texte></Bloc>
          <Bloc icone="modalite" ix={1.5} il={0.8} ih={0.8} titre="Modalités"><Puces elements={modalites.map((t) => ({ texte: t }))} /></Bloc>
          <Bloc icone="tarifs" ix={1.46} il={1} ih={1} titre="Tarif">
            <Texte gras>Sur demande</Texte>
            <Texte>Tarif communiqué sur demande à {contact}</Texte>
          </Bloc>
          <Bloc icone="public" ix={1.53} il={0.86} ih={0.67} titre="Intervenants"><Texte>{fiche.intervenants?.trim() || INTERVENANTS_DEFAUT}</Texte></Bloc>
        </Colonne>

        <Colonne x={9.35} y={7.22} l={10.08} hauteur={21.3} ecart={[0.33, 0.6]} droite>
          <Bloc icone="objectifs" ix={9.61} il={1.34} ih={1.34} titre="Objectifs pédagogiques" droite>
            <Texte>{fiche.objectif_general}</Texte>
            <SousTitre>{SOUS_TITRE_OBJECTIFS}</SousTitre>
            <Puces elements={fiche.objectifs.map((t) => ({ texte: t }))} />
          </Bloc>
          <Bloc icone="methodes" ix={9.61} il={1.4} ih={1.27} titre="Méthodes pédagogiques" droite>
            <Puces elements={methodesFiche(fiche).map(elementFiche)} />
          </Bloc>
          <Bloc icone="evaluation" ix={9.51} il={1.02} ih={1.31} titre="Notre signature pédagogique" droite>
            <Puces elements={SIGNATURE_MODELE} />
          </Bloc>
        </Colonne>
      </Page>

      {/* VERSO : mêmes cadres que le modèle ; un texte trop long est réduit pour tenir dans son cadre */}
      <Page>
        <Fond haut={1.93} hauteur={27.77} gauche={0} />
        <Rect x={8.88} y={2.97} l={11.07} h={24.52} fond="#fff" />
        <Rect x={1.04} y={2.97} l={6.95} h={24.52} fond={BLEU} />
        <Rect x={1.04} y={28.24} l={18.92} h={0.61} fond="#fff" />
        <Zone x={1.04} y={0.13} l={18.38} h={1.7} centre>
          <p style={{ fontSize: "14pt", lineHeight: 1.2, fontWeight: 700 }}>{reference ? `${reference} · ` : ""}{fiche.titre}</p>
        </Zone>

        <Colonne x={1.26} y={3.25} l={6.51} hauteur={24.1} ecart={[0.27, 0.9]} couleur="#fff">
          <Bloc icone="ressources" ix={1.54} il={0.66} ih={0.83} titre="Modalités d’évaluation"><Puces elements={EVALUATION_MODELE} /></Bloc>
          {suite.length > 0 && (
            <Bloc icone="accessibilite" ix={1.47} il={0.8} ih={0.8} titre="Suite de parcours">
              <Puces elements={suite.map((t) => ({ texte: t }))} />
            </Bloc>
          )}
          <Bloc icone="infos" ix={1.45} il={0.74} ih={0.74} titre="Accessibilité">
            <Texte>Accessible aux personnes en situation de handicap : nous contacter pour adapter les modalités.</Texte>
            <Texte><b>Référente handicap : </b>{mentions.referente_handicap} – {mentions.contact_handicap}</Texte>
          </Bloc>
          <Bloc icone="indicateurs" ix={1.58} il={0.91} ih={0.53} titre="Modalités et délais d’accès">
            <Texte>{ACCES_MODELE}</Texte>
            <Texte><b>Contact : </b>{mentions.contact.replace(/^nous contacter\s*:\s*/i, "")}</Texte>
          </Bloc>
          <Bloc icone="adresse" ix={1.4} il={0.78} ih={0.78} titre="Lieu"><Texte>{lieuFiche(fiche.modalite)}</Texte></Bloc>
        </Colonne>

        <Colonne x={9.35} y={3.28} l={10.08} hauteur={24.1} droite>
          <Bloc icone="programme" ix={9.59} il={0.96} ih={1.43} titre="Programme" droite decalage={1.45}>
            {programmeFiche(fiche).map((s, i) => (
              <div key={s.titre} style={{ marginTop: i ? "1.5pt" : 0 }}>
                <SousTitre>{s.titre}</SousTitre>
                {s.intro && <Texte>{s.intro}</Texte>}
                {s.points.length > 0 && <Puces elements={s.points.map((p) => ({ label: p.label, texte: p.texte }))} />}
              </div>
            ))}
            {fiche.les_plus.length > 0 && (
              <div style={{ marginTop: "8pt" }}>
                <Titre>Les +</Titre>
                {fiche.les_plus.map((p) => <Texte key={p} gras>{p}</Texte>)}
              </div>
            )}
          </Bloc>
        </Colonne>

        <footer style={{ position: "absolute", left: "1.04cm", right: "1.04cm", top: "28.08cm", display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <p style={{ fontSize: "9pt", lineHeight: 1.2, padding: "0.2cm 0 0 0.254cm" }}>Mise à jour : {moisFiche(majLe)}</p>
          <div style={{ textAlign: "right", padding: "0.1cm 0.254cm 0 0" }}>
            <p style={{ fontSize: "10pt", lineHeight: 1.2, fontWeight: 700 }}>ESME Executive Education · NDA {mentions.nda}</p>
            <p style={{ fontSize: "7pt", lineHeight: 1.3 }}>{mentions.nda_mention}</p>
          </div>
        </footer>
      </Page>
    </div>
  );
}

// Police du modèle : Arial, ou Liberation Sans (métriques identiques) embarquée pour le PDF.
const POLICE = ["Regular:400:normal", "Bold:700:normal", "Italic:400:italic", "BoldItalic:700:italic"]
  .map((v) => {
    const [f, w, s] = v.split(":");
    return `@font-face{font-family:"Fiche Arial";src:local("Arial${f === "Regular" ? "" : ` ${f.replace("BoldItalic", "Bold Italic")}`}"),url(${ICONES}/police/LiberationSans-${f}.ttf) format("truetype");font-weight:${w};font-style:${s};}`;
  })
  .join("");

/** Marges intérieures d'une zone de texte PowerPoint (0,254 cm × 0,127 cm). */
const BOITE: React.CSSProperties = { padding: "0.127cm 0.254cm" };
const TEXTE: React.CSSProperties = { fontSize: "9pt", lineHeight: "11.5pt", marginBottom: "1.5pt" };

function pos(x: number, y: number, l?: number, h?: number): React.CSSProperties {
  return { position: "absolute", left: `${x}cm`, top: `${y}cm`, ...(l !== undefined && { width: `${l}cm` }), ...(h !== undefined && { height: `${h}cm` }) };
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <article
      className="fiche-page relative mx-auto overflow-hidden bg-white"
      style={{ width: "21cm", height: "29.7cm", color: BLEU, fontFamily: '"Fiche Arial", Arial, "Liberation Sans", sans-serif' }}
    >
      {children}
    </article>
  );
}

/** Trame de fond du modèle, étirée comme dans le PowerPoint (21 × 24,49 cm au recto, 21 × 27,77 cm au verso). */
function Fond({ haut, gauche, hauteur }: { haut: number; gauche: number; hauteur: number }) {
  return (
    <div
      aria-hidden
      style={{
        position: "absolute", left: `${gauche}cm`, top: `${haut}cm`, width: "21cm", bottom: 0,
        backgroundImage: `url(${ICONES}/fond.png)`, backgroundSize: `21cm ${hauteur}cm`, backgroundRepeat: "repeat-y",
      }}
    />
  );
}

function Rect({ x, y, l, h, fond }: { x: number; y: number; l: number; h: number; fond: string }) {
  return <div aria-hidden style={{ ...pos(x, y, l, h), background: fond }} />;
}

/**
 * Cadre fixe du modèle. Son contenu (data-ajuster) est réduit par AjusteurFiche s'il
 * dépasse, comme l'ajustement automatique du texte de PowerPoint : rien ne sort du cadre.
 */
function Zone({ x, y, l, h, centre = false, fond, marges, couleur, children }: {
  x: number; y: number; l: number; h: number; centre?: boolean; fond?: string; marges?: string; couleur?: string; children: React.ReactNode;
}) {
  return (
    <div style={{ ...pos(x, y, l, h), overflow: "hidden", background: fond, color: couleur }}>
      <div
        data-ajuster
        style={{
          width: "100%", height: "100%", transformOrigin: "0 0", padding: marges ?? BOITE.padding,
          display: "flex", flexDirection: "column", justifyContent: centre ? "center" : "flex-start",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Colonne de blocs dans un cadre fixe : l'espace libre est partagé entre les blocs, entre
 * un écart minimal et un écart maximal (cm), comme dans le modèle ; si le texte ne tient
 * pas, la colonne entière est réduite (AjusteurFiche).
 */
function Colonne({ x, y, l, hauteur, couleur = BLEU, droite = false, ecart, children }: {
  x: number; y: number; l: number; hauteur: number; couleur?: string; droite?: boolean; ecart?: [number, number]; children: React.ReactNode;
}) {
  const blocs = Children.toArray(children);
  const [min, max] = ecart ?? [droite ? 0.33 : 0.27, droite ? 0.33 : 0.27];
  return (
    <div data-colonne={droite ? "droite" : "gauche"} style={{ ...pos(x, y, l, hauteur), overflow: "hidden", color: couleur }}>
      <div data-ajuster style={{ width: "100%", height: "100%", transformOrigin: "0 0", display: "flex", flexDirection: "column" }}>
        {blocs.map((b, i) => (
          <Fragment key={i}>
            {i > 0 && <div aria-hidden style={{ flex: "1 1 0", minHeight: `${min}cm`, maxHeight: `${max}cm` }} />}
            {b}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

/** Bloc du modèle : icône, puis la zone de texte 0,71 cm (gauche) ou ~1,35 cm (droite) plus bas. */
function Bloc({ icone, ix, il, ih, titre, droite = false, decalage, children }: {
  icone: string; ix: number; il: number; ih: number; titre: string; droite?: boolean; decalage?: number; children: React.ReactNode;
}) {
  const colonne = droite ? 9.35 : 1.26;
  return (
    <div style={{ position: "relative", flex: "none", paddingTop: `${decalage ?? (droite ? 1.39 : 0.75)}cm` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`${ICONES}/${icone}.svg`} alt="" style={{ ...pos(ix - colonne, 0, il, ih), objectFit: "contain", objectPosition: "left top" }} />
      <div style={BOITE}>
        <Titre>{titre}</Titre>
        {children}
      </div>
    </div>
  );
}

function Titre({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{ fontSize: "10pt", lineHeight: "13pt", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1pt", color: ROSE, marginBottom: "1.5pt" }}>
      {children}
    </h2>
  );
}

function SousTitre({ children }: { children: React.ReactNode }) {
  return (
    <h3 style={{ fontSize: "8.5pt", lineHeight: "11.5pt", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.6pt", marginTop: "3pt", marginBottom: "1.5pt", marginLeft: "0.026cm" }}>
      {children}
    </h3>
  );
}

function Texte({ gras = false, children }: { gras?: boolean; children: React.ReactNode }) {
  return <p style={{ ...TEXTE, fontWeight: gras ? 700 : 400 }}>{children}</p>;
}

function Puces({ elements }: { elements: ElementFiche[] }) {
  return (
    <ul>
      {elements.map((e, i) => (
        <li key={i} style={{ ...TEXTE, paddingLeft: "0.335cm", textIndent: "-0.335cm" }}>
          <span style={{ color: ROSE, fontSize: "9.9pt", display: "inline-block", width: "0.335cm", textIndent: 0 }}>•</span>
          {e.label && <b>{e.label} : </b>}
          {e.texte}
        </li>
      ))}
    </ul>
  );
}
