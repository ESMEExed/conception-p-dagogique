import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { classeurXlsx } from "@/lib/tableur";
import { mentions as mentionsLegales } from "@/lib/programmes";
import { chargerCoursLecteur, chargerEcransProduits, chargerElearning, reglagesElearning } from "./donnees";
import { capsulesAncrage, ErreurDocument, type DocumentElearning, feuillesQueoval, ficheDistance, guideMiseEnLigne, questionsDesEcrans } from "./documents";
import { capsulesVersDocx, ficheDistanceVersDocx, guideVersDocx, storyboardVersDocx } from "./documents-docx";
import { tailleMaxSuspend } from "./scorm";
import { duree } from "./regles";
import { dureeEcran } from "./storyboard";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Erreur à afficher telle quelle, avec son code HTTP (404 introuvable, 409 pas encore possible). */
export { DOCUMENTS, LIBELLES_DOCUMENT, type DocumentElearning } from "./documents";

export class RefusDocument extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/**
 * Construit un document d'accompagnement du module. Lève RefusDocument quand le document n'est pas
 * encore possible (storyboard absent, activités pas produites, assistance non renseignée).
 */
export async function documentElearning(supabase: SupabaseClient, id: string, doc: DocumentElearning): Promise<{ octets: Uint8Array; nom: string; mime: string }> {
  const c = await chargerElearning(supabase, id);
  if (!c) throw new RefusDocument("Introuvable", 404);
  const { e, ref } = c;
  if (!(e.storyboard.modules ?? []).length) throw new RefusDocument("Le storyboard n’est pas encore rédigé.", 409);
  const [ecrans, reglages, m] = await Promise.all([chargerEcransProduits(supabase, id), reglagesElearning(supabase), mentionsLegales(supabase)]);
  const base = `${ref ? `${ref} - ` : ""}${e.titre}`;
  const enTete = { titre: e.titre, reference: ref, mentions: m };
  const produits = ecrans.filter((x) => x.activite);
  const exigerValide = () => { if (!e.validations.storyboard) throw new RefusDocument("Validez d’abord le storyboard.", 409); };
  const exigerActivites = () => {
    exigerValide();
    if (!produits.length) throw new RefusDocument("Les activités ne sont pas encore produites (étape « Production »).", 409);
  };

  try {
    switch (doc) {
      case "storyboard":
        return { octets: await storyboardVersDocx({ ...enTete, objectifs: e.objectifs, sb: e.storyboard, ecrans, motsParMinute: reglages.mots_par_minute }), nom: `${base} - Storyboard`, mime: DOCX };
      case "fiche-distance": {
        exigerValide();
        const f = ficheDistance({
          titre: e.titre, reference: ref, format: e.format, sb: e.storyboard, ecrans, assistance: e.assistance ?? {},
          motsParMinute: reglages.mots_par_minute, seuil: reglages.seuil_reussite, essais: reglages.essais,
        });
        return { octets: await ficheDistanceVersDocx(f, { mentions: m }), nom: `${base} - Fiche formation a distance`, mime: DOCX };
      }
      case "guide": {
        exigerValide();
        const cours = (await chargerCoursLecteur(supabase, id, { apercu: false }))!;
        const total = ecrans.reduce((s, x) => s + dureeEcran(x.contenu, reglages.mots_par_minute), 0);
        const g = guideMiseEnLigne({
          titre: e.titre, modules: cours.modules.length, duree: duree(total), seuil: reglages.seuil_reussite, essais: reglages.essais,
          tailleSuspend: tailleMaxSuspend(cours), assistance: e.assistance ?? {},
        });
        return { octets: await guideVersDocx(g, enTete), nom: `${base} - Guide de mise en ligne`, mime: DOCX };
      }
      case "ancrage": {
        exigerActivites();
        const caps = capsulesAncrage(e.storyboard, ecrans);
        return { octets: await capsulesVersDocx(caps, { ...enTete, ancrage: e.storyboard.ancrage }), nom: `${base} - Capsules d'ancrage`, mime: DOCX };
      }
      case "queoval": {
        exigerActivites();
        const qs = questionsDesEcrans(ecrans);
        if (!qs.length) throw new RefusDocument("Aucune question à choix dans les activités produites : rien à exporter vers Queoval.", 409);
        return { octets: await classeurXlsx(feuillesQueoval(qs, { titre: e.titre, reference: ref, objectifs: e.objectifs })), nom: `${base} - Questions Queoval`, mime: XLSX };
      }
    }
  } catch (err) {
    if (err instanceof ErreurDocument) throw new RefusDocument(err.message, 409);
    throw err;
  }
}
