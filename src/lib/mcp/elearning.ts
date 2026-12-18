import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/env";
import { estEquipe } from "@/lib/roles";
import { chargerEcransProduits, chargerElearning, creerElearning, ErreurElearning, reglagesElearning, tacheEnCours, type EcranProduit } from "@/lib/elearning/donnees";
import { LIBELLES_ETAPE, LIBELLES_STATUT, duree, moduleVisible } from "@/lib/elearning/regles";
import { EcranIA, dureeEcran, identifiantEcran, type ContenuEcran } from "@/lib/elearning/storyboard";
import { ActiviteIA } from "@/lib/elearning/activites";
import { lireActivite } from "@/lib/elearning/lecteur";
import { chargerControle } from "@/lib/elearning/controle";
import { LIBELLES_RUBRIQUE, bloquantsQualite, parRubrique } from "@/lib/elearning/qualite";
import type { Identite } from "./jetons";
import { ErreurOutil, getProgramme } from "./outils";

/**
 * Outils MCP du module e-learning : créer la déclinaison e-learning d'une formation, la lire,
 * corriger un écran, lancer le contrôle qualité. Mêmes droits et mêmes garde-fous que dans
 * l'application (droits de la base, module masqué, storyboard validé, rédaction en cours).
 */

const lien = (chemin: string) => `${SITE_URL.replace(/\/$/, "")}${chemin}`;

async function journaliser(supabase: SupabaseClient, action: string, id: string, details: Record<string, unknown> = {}) {
  await supabase.rpc("journaliser", { p_action: action, p_objet_type: "elearning", p_objet_id: id, p_details: { via: "mcp", ...details } });
}

/** Le module e-learning doit être visible pour ce rôle (interrupteur des réglages). */
async function exigerVisible(supabase: SupabaseClient, identite: Identite) {
  if (!moduleVisible(await reglagesElearning(supabase), identite.role)) {
    throw new ErreurOutil("Le module e-learning n’est pas ouvert à ce compte (Réglages › E-learning).");
  }
}

async function charger(supabase: SupabaseClient, id: string) {
  const c = await chargerElearning(supabase, id);
  if (!c) throw new ErreurOutil("Module e-learning introuvable, ou non accessible avec ce compte.");
  return c;
}

const versEcran = (x: EcranProduit, motsParMinute: number, complet: boolean) => ({
  id: x.id,
  ident: identifiantEcran(x),
  module: x.module,
  ordre: x.ordre,
  titre: x.contenu.titre,
  type_activite: x.contenu.type_activite,
  evaluation: x.contenu.evaluation,
  objectif: x.contenu.objectif,
  duree_min: dureeEcran(x.contenu, motsParMinute),
  corrige_a_la_main: x.modifie_main,
  activite_produite: Boolean(lireActivite(x.activite)),
  points_a_verifier: x.a_verifier.filter((p) => !p.leve_le).map((p) => p.texte),
  ...(complet ? { contenu: x.contenu, activite: x.activite ?? null } : {}),
});

// ---------------------------------------------------------------------------------------------
/** Crée la déclinaison e-learning d'une formation (déroulé copié tel quel ; l'original n'est pas touché). */
export async function createElearningFromProgramme(supabase: SupabaseClient, identite: Identite, cle: { id?: string; ref?: string }) {
  if (!estEquipe(identite.role)) throw new ErreurOutil("Cet outil est réservé aux administrateurs et aux concepteurs.");
  await exigerVisible(supabase, identite);
  const p = await getProgramme(supabase, cle);
  let id: string;
  try {
    id = await creerElearning(supabase, p.id);
  } catch (e) {
    if (e instanceof ErreurElearning) throw new ErreurOutil(e.message);
    throw e;
  }
  await journaliser(supabase, "creation_elearning", id, { programme: p.id });
  return {
    id,
    titre: p.fiche?.titre ?? null,
    etape: LIBELLES_ETAPE.cadrage,
    lien: lien(`/elearning/${id}`),
    suite: "Dans Forge : cadrage (format, durée visée, public), puis transposition du déroulé, storyboard et production. La rédaction IA se lance depuis l’application.",
  };
}

// ---------------------------------------------------------------------------------------------
/**
 * Un module e-learning : cadrage, étape, validations, scénario, écrans (résumé ; contenu complet
 * d'un module ou d'un écran sur demande) et points bloquants du contrôle qualité.
 */
export async function getElearning(supabase: SupabaseClient, identite: Identite, a: { id: string; module?: number; ecran?: string }) {
  await exigerVisible(supabase, identite);
  const { e, ref } = await charger(supabase, a.id);
  const [ecrans, reglages] = await Promise.all([chargerEcransProduits(supabase, a.id), reglagesElearning(supabase)]);
  const complet = (x: EcranProduit) => (a.ecran ? x.id === a.ecran || identifiantEcran(x) === a.ecran.toUpperCase() : a.module ? x.module === a.module : false);
  const choisis = ecrans.filter((x) => (a.ecran ? complet(x) : a.module ? x.module === a.module : true));
  if (a.ecran && !choisis.length) throw new ErreurOutil(`Écran « ${a.ecran} » introuvable dans ce module.`);
  const total = ecrans.reduce((s, x) => s + dureeEcran(x.contenu, reglages.mots_par_minute), 0);
  return {
    id: e.id,
    titre: e.titre,
    reference: ref,
    programme_id: e.programme_id,
    lien: lien(`/elearning/${e.id}`),
    etape: LIBELLES_ETAPE[e.etape],
    statut: LIBELLES_STATUT[e.statut],
    redaction_en_cours: tacheEnCours(e.generation, Date.now()) ? e.generation?.libelle ?? "oui" : null,
    validations: Object.fromEntries(Object.entries(e.validations).map(([k, v]) => [k, v ? `${v.nom}, ${v.le.slice(0, 10)}` : null])),
    cadrage: { format: e.format, duree_visee_min: e.duree_visee_min, public_cible: e.public_cible, contexte_metier: e.contexte_metier, equipement: e.equipement },
    objectifs: e.objectifs,
    scenario: {
      fil_rouge: e.storyboard.fil_rouge ?? null,
      modules: (e.storyboard.modules ?? []).map((m, i) => ({ numero: i + 1, titre: m.titre, objectif_operationnel: m.objectif_operationnel, duree_visee_min: m.duree_visee_min })),
      evaluation: e.storyboard.evaluation ?? null,
      ancrage: e.storyboard.ancrage ?? null,
    },
    duree_calculee: duree(total),
    assistance: e.assistance ?? {},
    nombre_ecrans: ecrans.length,
    ecrans: choisis.map((x) => versEcran(x, reglages.mots_par_minute, complet(x))),
  };
}

// ---------------------------------------------------------------------------------------------
/** Champs du storyboard modifiables une fois le storyboard validé (comme dans l'éditeur de production). */
const CHAMPS_PRODUCTION = new Set(["titre", "evaluation", "contenu"]);

export type ModificationEcran = {
  id: string;
  ecran: string;
  contenu?: Partial<ContenuEcran>;
  activite?: Record<string, unknown>;
};

/**
 * Corrige un écran : champs du storyboard (fusionnés avec l'existant et validés) et/ou activité
 * jouable (validée par le schéma des activités). L'écran passe « corrigé à la main » : l'IA ne le
 * remplacera plus ; toute modification retire la validation du contrôle qualité.
 */
export async function updateElearningScreen(supabase: SupabaseClient, identite: Identite, a: ModificationEcran) {
  await exigerVisible(supabase, identite);
  const { e } = await charger(supabase, a.id);
  const { data: editable } = await supabase.rpc("peut_editer_elearning", { p_elearning: a.id });
  if (editable !== true) throw new ErreurOutil("Ce compte ne peut pas modifier ce module e-learning.");
  if (tacheEnCours(e.generation, Date.now())) throw new ErreurOutil("Une rédaction est en cours sur ce module : réessayez quand elle sera terminée.");
  const champs = Object.keys(a.contenu ?? {});
  if (!champs.length && !a.activite) throw new ErreurOutil("Rien à modifier : fournissez « contenu » et/ou « activite ».");

  const ecrans = await chargerEcransProduits(supabase, a.id);
  const x = ecrans.find((y) => y.id === a.ecran || identifiantEcran(y) === a.ecran.toUpperCase());
  if (!x) throw new ErreurOutil(`Écran « ${a.ecran} » introuvable dans ce module.`);
  const valide = Boolean(e.validations.storyboard);
  const maj: Record<string, unknown> = {};

  if (champs.length) {
    const interdits = valide ? champs.filter((c) => !CHAMPS_PRODUCTION.has(c)) : [];
    if (interdits.length) {
      throw new ErreurOutil(`Le storyboard est validé : seuls le titre, l’évaluation et le contenu se modifient encore (pas ${interdits.join(", ")}). Rouvrez le storyboard dans Forge pour le reste.`);
    }
    const r = EcranIA.omit({ a_verifier: true }).strict().safeParse({ ...x.contenu, ...a.contenu });
    if (!r.success) throw new ErreurOutil(`Écran invalide : ${r.error.issues.map((i) => `${i.path.join(".") || "contenu"} (${i.message})`).join(" ; ")}.`);
    const c = r.data;
    if (c.objectif < 1 || c.objectif > e.objectifs.length) throw new ErreurOutil(`Objectif inconnu : de 1 à ${e.objectifs.length}.`);
    if (!c.titre.trim()) throw new ErreurOutil("Le titre est obligatoire.");
    maj.contenu = c;
    maj.modifie_main = true;
  }
  if (a.activite) {
    if (!valide) throw new ErreurOutil("L’activité jouable se modifie une fois le storyboard validé.");
    const r = ActiviteIA.safeParse(a.activite);
    if (!r.success) throw new ErreurOutil(`Activité invalide : ${r.error.issues.slice(0, 8).map((i) => `${i.path.join(".") || "activite"} (${i.message})`).join(" ; ")}.`);
    maj.activite = r.data;
    maj.activite_modifiee = true;
  }

  const { error } = await supabase.from("elearning_ecrans").update(maj).eq("id", x.id).eq("elearning_id", a.id);
  if (error) throw new ErreurOutil(`Enregistrement refusé : ${error.message}`);
  await journaliser(supabase, "modification_ecran_elearning", a.id, { ecran: identifiantEcran(x), champs, activite: Boolean(a.activite) });
  return {
    ecran: identifiantEcran(x),
    enregistre: [...champs, ...(a.activite ? ["activite"] : [])],
    lien: lien(`/elearning/${a.id}/${valide ? `production?ecran=${x.id}` : "storyboard"}`),
    rappel: e.validations.controle ? "La validation du contrôle qualité est retirée : à refaire avant l’export." : null,
  };
}

// ---------------------------------------------------------------------------------------------
/** Contrôle qualité automatique : points bloquants et à savoir, par rubrique, avec l'écran concerné. */
export async function checkElearningQuality(supabase: SupabaseClient, identite: Identite, a: { id: string }) {
  await exigerVisible(supabase, identite);
  const d = await chargerControle(supabase, a.id);
  if (!d) throw new ErreurOutil("Module e-learning introuvable, ou non accessible avec ce compte.");
  if (!d.e.validations.storyboard) throw new ErreurOutil("Le contrôle porte sur le storyboard validé : validez d’abord le storyboard dans Forge.");
  const bloq = bloquantsQualite(d.controles);
  await journaliser(supabase, "controle_elearning", a.id, { bloquants: bloq.length });
  return {
    id: a.id,
    titre: d.e.titre,
    lien: lien(`/elearning/${a.id}/controle`),
    valide: d.e.validations.controle ? `${d.e.validations.controle.nom}, ${d.e.validations.controle.le.slice(0, 10)}` : null,
    bloquants: bloq.length,
    a_savoir: d.controles.length - bloq.length,
    pret_a_valider: !bloq.length,
    relecture_ia: d.e.relecture ? { le: d.e.relecture.le, synthese: d.e.relecture.synthese } : null,
    rubriques: parRubrique(d.controles).map(({ rubrique, points }) => ({
      rubrique: LIBELLES_RUBRIQUE[rubrique],
      conforme: !points.length,
      points: points.map((p) => ({ niveau: p.niveau === "bloquant" ? "bloquant" : "à savoir", message: p.message, ecran: p.ecran?.ident ?? null })),
    })),
    suite: bloq.length
      ? "Corrigez les points bloquants (update_elearning_screen ou l’éditeur de Forge), puis relancez ce contrôle."
      : "Aucun point bloquant : la validation et l’export se font dans Forge, étape « Contrôle et export ».",
  };
}
