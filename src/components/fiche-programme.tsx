import type { Fiche } from "@/lib/fiche/schema";
import { INTRO_METHODES, INTRO_OBJECTIFS, LIGNE_EVALUATION, heuresDe } from "@/lib/fiche/regles";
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

/** Durée au format de la fiche : « ½ journée (3,5 heures) », « 2 jours (14 heures) ». */
export function dureeFiche(jours: number): string {
  const h = String(heuresDe(jours)).replace(".", ",");
  if (jours === 0.5) return `½ journée (${h} heures)`;
  const n = Number.isInteger(jours) ? String(jours) : String(jours).replace(".", ",");
  return `${n} jour${jours > 1 ? "s" : ""} (${h} heures)`;
}

export function dateFiche(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
}

/**
 * Fiche programme ESME Executive Education, recto-verso A4 (794 × 1123 px à 96 dpi),
 * reproduite d'après le modèle PowerPoint « Fiche Prog » : colonne bleue à gauche avec
 * les informations pratiques, contenu pédagogique à droite. Même rendu à l'écran, à
 * l'impression et dans l'export PDF.
 */
export function FicheProgramme({ fiche, reference, mentions, majLe }: Props) {
  const prerequis = fiche.prerequis.filter((p) => p.trim());
  return (
    <div data-testid="fiche-programme" className="fiche-programme flex flex-col gap-6 print:gap-0">
      {/* RECTO */}
      <Page>
        <header className="absolute left-[46px] top-[34px] flex items-stretch">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${ICONES}/logo.svg`} alt="ESME Executive Education" width={76} height={95} />
          <span className="mx-[28px] w-px" style={{ background: BLEU }} aria-hidden />
          <div className="flex w-[520px] flex-col justify-center">
            <h1 className="text-[26px] font-bold leading-[1.22]" style={{ color: BLEU }} data-testid="fiche-titre">{fiche.titre}</h1>
            <p className="mt-1 text-[15px]" style={{ color: BLEU }}>
              RÉF : <span data-testid="fiche-ref">{reference ?? "à attribuer"}</span>
            </p>
          </div>
        </header>

        <Colonne haut={234} bas={1083}>
          <BlocGauche icone="public" titre="Public concerné"><p>{fiche.public_cible}</p></BlocGauche>
          <BlocGauche icone="prerequis" titre="Prérequis">
            <Puces elements={prerequis.length ? prerequis : ["Aucun"]} />
          </BlocGauche>
          <BlocGauche icone="duree" titre="Durée"><p>{dureeFiche(fiche.duree_jours)}</p></BlocGauche>
          <BlocGauche icone="modalite" titre="Modalité"><p>{fiche.modalite}</p></BlocGauche>
          <BlocGauche icone="tarifs" titre="Tarifs"><p>Tarif communiqué sur demande à {courriel(mentions.contact)}</p></BlocGauche>
        </Colonne>

        <section className="absolute left-[352px] right-[52px] top-[200px] flex flex-col gap-[34px]">
          <BlocDroit icone="objectifs" titre="Objectifs">
            <SousTitre>Objectif général</SousTitre>
            <p>{fiche.objectif_general}</p>
            <SousTitre className="mt-3">Objectifs pédagogiques</SousTitre>
            <p className="font-bold">{INTRO_OBJECTIFS}</p>
            <Puces elements={fiche.objectifs} />
          </BlocDroit>
          <BlocDroit icone="methodes" titre="Méthodes et moyens pédagogiques">
            <p className="font-bold">{INTRO_METHODES}</p>
            <Puces elements={fiche.methodes} />
            {fiche.plateau_technique.necessaire && fiche.plateau_technique.mention && (
              <p className="mt-1 italic">{fiche.plateau_technique.mention}</p>
            )}
          </BlocDroit>
          <BlocDroit icone="evaluation" titre="Modalités d’évaluation">
            <p>L’évaluation des acquis se fait via :</p>
            <Puces elements={["Un auto-positionnement initial", "Une évaluation individuelle finale des acquis"]} />
          </BlocDroit>
        </section>
      </Page>

      {/* VERSO : s'allonge si le programme dépasse la page */}
      <Page extensible>
        <Colonne haut={84} bas={1048}>
          <BlocGauche icone="ressources" titre="Ressources pédagogiques">
            <p>Les participants reçoivent :</p>
            <Puces elements={["Support pédagogique"]} />
          </BlocGauche>
          <BlocGauche icone="accessibilite" titre="Accessibilité">
            <p>
              Nos formations sont accessibles à tous ; en cas de besoin spécifique (notamment situation de handicap), merci de nous
              contacter à {mentions.contact_handicap} afin d’adapter les modalités pédagogiques.
            </p>
          </BlocGauche>
          <BlocGauche icone="infos" titre="Infos utiles">
            <Puces
              elements={[
                <><b>Modalités d’accès :</b> pour vous inscrire et nous écrire : {courriel(mentions.contact)}</>,
                <><b>Délais d’accès :</b> sur demande à minima 2 semaines avant la date souhaitée en fonction des disponibilités des formateurs.</>,
                <><b>Référent pédagogique :</b> {mentions.referente_handicap} – {mentions.contact_handicap}</>,
              ]}
            />
          </BlocGauche>
          <BlocGauche icone="indicateurs" titre="Indicateurs de performance"><p>Coconstruits avec vous</p></BlocGauche>
          <BlocGauche icone="adresse" titre="Adresse">
            <p>ESME bâtiment Brandebourg<br />65 bd de Brandebourg<br />94200 Ivry-sur-Seine</p>
          </BlocGauche>
        </Colonne>

        <section className="relative ml-[352px] mr-[52px] pb-[90px] pt-[64px]">
          <BlocDroit icone="programme" titre="Programme">
            <div className="space-y-[14px]">
              {fiche.programme.map((s) => (
                <div key={s.titre}>
                  <SousTitre>{s.titre}</SousTitre>
                  {s.intro && <p>{s.intro}</p>}
                  {s.points.length > 0 && (
                    <Puces
                      elements={s.points.map((p) => (
                        <>{p.label && <b>{p.label} : </b>}{p.texte}</>
                      ))}
                    />
                  )}
                </div>
              ))}
              <SousTitre>{LIGNE_EVALUATION}</SousTitre>
              {fiche.les_plus.length > 0 && (
                <div>
                  <SousTitre>Les +</SousTitre>
                  <Puces elements={fiche.les_plus} />
                </div>
              )}
            </div>
          </BlocDroit>
        </section>

        <footer className="absolute bottom-[26px] left-[46px] right-[52px] flex items-end justify-between text-[11px]">
          <div>
            <p style={{ color: BLEU }}>Dernière mise à jour {dateFiche(majLe)}</p>
            <p className="mt-0.5 text-[9px]" style={{ color: BLEU }}>
              NDA {mentions.nda} – {mentions.nda_mention}. Référente handicap : {mentions.referente_handicap}.
            </p>
          </div>
          <p className="font-bold" style={{ color: BLEU }}>ESME Executive Education</p>
        </footer>
      </Page>
    </div>
  );
}

/** Adresse e-mail extraite de la mention de contact (« … – executive-education@esme.fr »). */
function courriel(contact: string): string {
  return contact.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "executive-education@esme.fr";
}

function Page({ children, extensible = false }: { children: React.ReactNode; extensible?: boolean }) {
  return (
    <article
      className="fiche-page relative mx-auto bg-white text-[12.5px] leading-[1.4]"
      style={{
        width: 794,
        ...(extensible ? { minHeight: 1123 } : { height: 1123 }),
        color: BLEU,
        fontFamily: "Arial, Helvetica, sans-serif",
        backgroundImage: `url(${ICONES}/fond.png)`,
        backgroundSize: "100% 100%",
      }}
    >
      {children}
    </article>
  );
}

function Colonne({ haut, bas, children }: { haut: number; bas: number; children: React.ReactNode }) {
  return (
    <aside
      className="absolute left-[39px] flex w-[263px] flex-col justify-evenly px-[17px] py-6 text-white"
      style={{ top: haut, height: bas - haut, background: BLEU }}
    >
      {children}
    </aside>
  );
}

function Icone({ nom, taille }: { nom: string; taille: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`${ICONES}/${nom}.svg`} alt="" width={taille} height={taille} className="object-contain object-left" style={{ height: taille }} />;
}

function Libelle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: ROSE }}>{children}</h2>;
}

function BlocGauche({ icone, titre, children }: { icone: string; titre: string; children: React.ReactNode }) {
  return (
    <div>
      <Icone nom={icone} taille={28} />
      <div className="mt-2"><Libelle>{titre}</Libelle></div>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}

function BlocDroit({ icone, titre, children }: { icone: string; titre: string; children: React.ReactNode }) {
  return (
    <div>
      <Icone nom={icone} taille={40} />
      <div className="mt-2.5"><Libelle>{titre}</Libelle></div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function SousTitre({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h3 className={`text-[10.5px] font-bold uppercase tracking-[0.06em] ${className}`}>{children}</h3>;
}

function Puces({ elements }: { elements: React.ReactNode[] }) {
  return (
    <ul>
      {elements.map((e, i) => (
        <li key={i} className="flex gap-1.5 pl-1">
          <span style={{ color: ROSE }}>•</span>
          <span>{e}</span>
        </li>
      ))}
    </ul>
  );
}
