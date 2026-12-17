import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ActiviteIA, estNotee, problemesActivite, retenirActivites, type Activite } from "@/lib/elearning/activites";
import { assemblerCours, type CoursLecteur } from "@/lib/elearning/lecteur";
import {
  COULEURS_LECTEUR, PAIRES_LECTEUR, RUBRIQUES_QUALITE, bloquantsQualite, contraste, controlesQualite, estEnAttente, parRubrique, verifierContrastes,
} from "@/lib/elearning/qualite";
import { RelectureIA, messageRelecture, verifierRelecture } from "@/lib/elearning/relecture";
import { TAILLE_MAX_MEDIA, TYPES_MEDIA, cspLecteur, fichierMediaValide, fichiersMedias, nomMedia } from "@/lib/elearning/medias";
import { paquetScorm12 } from "@/lib/elearning/paquet-scorm";
import { controlesExport } from "@/lib/elearning/scorm";
import type { Ecran } from "@/lib/elearning/storyboard";
import { unzipSync, strFromU8 } from "fflate";
import { ACTIVITES, activitesSimulees } from "./fixtures/activites";
import { storyboardSimule } from "./fixtures/storyboard";

const require = createRequire(import.meta.url);
const Coeur = require("../public/elearning-lecteur/lecteur.js") as {
  noteEstimation: (v: number, r: number, t: number) => number;
  niveauAide: (i: number, n: number) => string;
  sousTitres: (d: { debut: number; fin: number; texte: string }[]) => string;
};

type Ligne = Ecran & { activite?: unknown };
const MENTIONS = { referente_handicap: "Aude Bosvieux", contact_handicap: "aude.bosvieux@esme.fr", nda: "11941432494", nda_mention: "Cet enregistrement ne vaut pas agrément de l’État" };
const ASSISTANCE = { technique: "Support plateforme, par courriel", pedagogique: "Équipe pédagogique, par courriel", delai: "Sous 48 heures ouvrées" };

/** Un module complet et propre : points « à vérifier » levés, assistance renseignée, activités produites. */
function moduleComplet() {
  const { scenario, ecrans } = storyboardSimule([1, 2, 3], 2);
  const lignes: Ligne[] = ecrans.flatMap((liste, i) =>
    liste.map((x, j) => {
      const { a_verifier, ...contenu } = x;
      return {
        id: `0000000${i}-0000-4000-8000-00000000000${j}`, module: i + 1, ordre: j + 1, contenu,
        a_verifier: a_verifier.map((texte) => ({ texte, leve_par: "Relectrice", leve_le: "2026-12-01T10:00:00Z" })), modifie_main: false,
      };
    }),
  );
  for (const m of [1, 2]) for (const a of activitesSimulees(m, lignes.filter((l) => l.module === m).map((l) => l.ordre))) lignes.find((l) => l.module === m && l.ordre === a.ordre)!.activite = a.activite;
  return { scenario, lignes };
}

function controler(o: { lignes: Ligne[]; scenario: ReturnType<typeof storyboardSimule>["scenario"]; assistance?: CoursLecteur["assistance"]; relecture?: { le: string } | null; derniere?: string | null }) {
  const cours = assemblerCours({
    id: "12345678-aaaa-4bbb-8ccc-1234567890ab", titre: "Répondre à un appel d’offres", objectifs: ["Décider", "Chiffrer"], prerequis: [], storyboard: o.scenario, ecrans: o.lignes,
    mentions: MENTIONS, assistance: o.assistance ?? ASSISTANCE, seuil: 80, essais: 2, motsParMinute: 200, apercu: false,
  });
  return controlesQualite({
    objectifs: ["Décider", "Chiffrer"], lignes: [1, 2, 3].map((ordre) => ({ ordre, decision: "elearning" as const })), modules: o.scenario.modules, ecrans: o.lignes,
    motsParMinute: 200, cours, filRouge: o.scenario.fil_rouge, relecture: o.relecture === undefined ? { le: "2026-12-10T00:00:00Z" } : o.relecture, derniereModification: o.derniere ?? null,
  });
}
const avec = (l: Ligne[], i: number, p: Partial<Ligne>) => l.map((x, k) => (k === i ? { ...x, ...p } : x));
const media = (fichier = ""): Activite => ({ ...(ACTIVITES.media as Extract<Activite, { genre: "media" }>), fichier });

describe("contrôle qualité : contrastes du lecteur", () => {
  it("rapport de contraste WCAG", () => {
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contraste("#ffffff", "#ffffff")).toBe(1);
  });

  it("les couleurs contrôlées sont bien celles de la feuille de style du lecteur", () => {
    const css = readFileSync("public/elearning-lecteur/lecteur.css", "utf8");
    const nomsCss: Record<string, string> = { bleu: "bleu", nuit: "nuit", prune: "prune", framboise: "framboise", framboiseFonce: "framboise-fonce", sable: "sable", creme: "creme", texte: "texte", vert: "vert" };
    for (const [cle, nom] of Object.entries(nomsCss)) expect(css, nom).toContain(`--${nom}:${COULEURS_LECTEUR[cle as keyof typeof COULEURS_LECTEUR]}`);
  });

  it("tous les couples texte / fond du lecteur atteignent le niveau AA", () => {
    for (const p of verifierContrastes()) expect(p.ok, `${p.usage} : ${p.rapport}`).toBe(true);
    // Blanc sur framboise clair : insuffisant pour du petit texte (d'où le framboise foncé des pastilles).
    expect(verifierContrastes([{ usage: "t", texte: "#ffffff", fond: COULEURS_LECTEUR.framboise }])[0].ok).toBe(false);
    expect(PAIRES_LECTEUR.length).toBeGreaterThanOrEqual(10);
  });
});

describe("contrôle qualité : points bloquants", () => {
  it("un module complet n'a aucun point bloquant ; rubriques dans l'ordre", () => {
    const { scenario, lignes } = moduleComplet();
    const r = controler({ scenario, lignes });
    expect(bloquantsQualite(r)).toEqual([]);
    expect(parRubrique(r).map((x) => x.rubrique)).toEqual([...RUBRIQUES_QUALITE]);
  });

  it("textes en attente, « à vérifier », « argent public » et points ouverts bloquent, avec le lien vers l'écran", () => {
    const { scenario, lignes } = moduleComplet();
    const c = lignes[1].contenu;
    const l = avec(avec(lignes, 1, { contenu: { ...c, contenu: `${c.contenu} TODO` } }), 2, { contenu: { ...lignes[2].contenu, titre: "Le rôle de l’argent public" }, a_verifier: [{ texte: "Seuil de procédure" }] });
    const b = bloquantsQualite(controler({ scenario, lignes: l }));
    expect(b.find((p) => p.message.includes("en attente"))?.ecran).toEqual({ id: lignes[1].id, ident: "M1-E2" });
    expect(b.some((p) => p.rubrique === "exactitude" && p.message.includes("argent public"))).toBe(true);
    expect(b.some((p) => p.message.includes("Seuil de procédure"))).toBe(true);
    expect(estEnAttente("Texte à compléter")).toBe(true);
    expect(estEnAttente("Insérez [1] ici")).toBe(false);
  });

  it("un objectif évalué sans activité notée bloque", () => {
    const { scenario, lignes } = moduleComplet();
    // Tous les écrans qui évaluent l'objectif 2 passent en « information » (non notée).
    const l = lignes.map((x) => (x.contenu.objectif === 2 && x.contenu.evaluation !== "aucune" ? { ...x, activite: ACTIVITES.information } : x));
    expect(bloquantsQualite(controler({ scenario, lignes: l })).some((p) => p.rubrique === "objectifs" && p.message.startsWith("Objectif 2"))).toBe(true);
  });

  it("activité absente ou incomplète, assistance non renseignée : bloquant", () => {
    const { scenario, lignes } = moduleComplet();
    const qcm = ACTIVITES.qcm as Extract<Activite, { genre: "qcm" }>;
    const l = avec(avec(lignes, 0, { activite: undefined }), 3, { activite: { ...qcm, questions: [{ ...qcm.questions[0], choix: qcm.questions[0].choix.map((x) => ({ ...x, correct: false })) }] } });
    const b = bloquantsQualite(controler({ scenario, lignes: l, assistance: { technique: "x", pedagogique: "y" } }));
    expect(b.some((p) => p.ecran?.ident === "M1-E1" && p.message.includes("aucune activité"))).toBe(true);
    expect(b.some((p) => p.ecran?.ident === "M1-E4" && p.rubrique === "activites")).toBe(true);
    expect(b.some((p) => p.rubrique === "diffusion" && p.message.includes("Assistance"))).toBe(true);
  });

  it("médias : à déposer (à savoir), déposé sans durée (bloquant), sans transcription (bloquant, accessibilité)", () => {
    const { scenario, lignes } = moduleComplet();
    const r1 = controler({ scenario, lignes: avec(lignes, 2, { activite: media() }) });
    expect(bloquantsQualite(r1)).toEqual([]);
    expect(r1.some((p) => p.niveau === "avertissement" && p.message.includes("pas encore déposé"))).toBe(true);
    const r2 = controler({ scenario, lignes: avec(lignes, 2, { activite: media("m1-e3-temoignage.mp4") }) });
    expect(bloquantsQualite(r2).some((p) => p.message.includes("sans durée"))).toBe(true);
    const sans = { ...media(), transcription: "" } as Activite;
    expect(bloquantsQualite(controler({ scenario, lignes: avec(lignes, 2, { activite: sans }) })).some((p) => p.rubrique === "accessibilite")).toBe(true);
  });

  it("relecture absente ou ancienne : à savoir, jamais bloquant", () => {
    const { scenario, lignes } = moduleComplet();
    expect(controler({ scenario, lignes, relecture: null }).some((p) => p.message.includes("pas encore faite"))).toBe(true);
    const r = controler({ scenario, lignes, relecture: { le: "2026-12-01T00:00:00Z" }, derniere: "2026-12-02T00:00:00Z" });
    expect(r.some((p) => p.niveau === "avertissement" && p.message.includes("depuis la relecture"))).toBe(true);
  });
});

describe("nouvelles activités", () => {
  it("formes valides ; zones notées seulement avec des questions ; synthèse et média non notés", () => {
    for (const g of ["zones", "curseur", "demonstration", "synthese", "media"] as const) expect(ActiviteIA.safeParse(ACTIVITES[g]).success, g).toBe(true);
    expect(estNotee(ACTIVITES.zones)).toBe(true);
    expect(estNotee({ ...(ACTIVITES.zones as Extract<Activite, { genre: "zones" }>), questions: [] })).toBe(false);
    expect(estNotee(ACTIVITES.curseur)).toBe(true);
    expect(estNotee(ACTIVITES.demonstration)).toBe(true);
    expect(estNotee(ACTIVITES.synthese)).toBe(false);
    expect(estNotee(ACTIVITES.media)).toBe(false);
  });

  it("problèmes repérés : curseur incohérent, démonstration sans distracteur, média mal découpé", () => {
    const c = ACTIVITES.curseur as Extract<Activite, { genre: "curseur" }>;
    expect(problemesActivite({ ...c, reponse: 150 }).length).toBeGreaterThan(0);
    expect(problemesActivite({ ...c, min: 10, max: 5 }).length).toBeGreaterThan(0);
    const d = ACTIVITES.demonstration as Extract<Activite, { genre: "demonstration" }>;
    expect(problemesActivite({ ...d, etapes: d.etapes.map((x) => ({ ...x, distracteurs: [] })) }).length).toBeGreaterThan(0);
    const m = media("x.mp4") as Extract<Activite, { genre: "media" }>;
    expect(problemesActivite({ ...m, decoupage: [] }).length).toBeGreaterThan(0);
    expect(problemesActivite({ ...m, decoupage: [{ debut: 5, fin: 2, texte: "a" }] }).length).toBeGreaterThan(0);
    expect(problemesActivite({ ...m, alternative: "" }).length).toBeGreaterThan(0);
  });

  it("l'IA ne peut pas inventer un fichier média", () => {
    const r = retenirActivites([{ ordre: 1, type_activite: "media", activite_modifiee: false }], [{ ordre: 1, activite: media("invente.mp4") }]);
    expect((r.retenues[0].activite as Extract<Activite, { genre: "media" }>).fichier).toBe("");
  });

  it("lecteur : note d'une estimation, aide dégressive, sous-titres WebVTT", () => {
    expect(Coeur.noteEstimation(60, 60, 10)).toBe(1);
    expect(Coeur.noteEstimation(70, 60, 10)).toBe(1);
    expect(Coeur.noteEstimation(78, 60, 10)).toBe(0.5);
    expect(Coeur.noteEstimation(90, 60, 10)).toBe(0);
    expect(Coeur.noteEstimation(3, 3, 0)).toBe(1);
    expect([0, 1, 2, 3, 4, 5].map((i) => Coeur.niveauAide(i, 6))).toEqual(["complete", "complete", "sur-erreur", "sur-erreur", "aucune", "aucune"]);
    const vtt = Coeur.sousTitres([{ debut: 0, fin: 6.5, texte: "Bonjour --> tous" }, { debut: 3, fin: 2, texte: "ignoré" }, { debut: 3725, fin: 3726, texte: "fin" }]);
    expect(vtt).toBe("WEBVTT\n\n1\n00:00:00.000 --> 00:00:06.500\nBonjour → tous\n\n2\n01:02:05.000 --> 01:02:06.000\nfin\n");
  });
});

describe("médias déposés", () => {
  it("noms de fichiers sûrs, types et taille", () => {
    expect(nomMedia("M1-E3", "Témoignage Acheteuse (v2).MP4", "video/mp4")).toBe("m1-e3-temoignage-acheteuse-v2.mp4");
    expect(nomMedia("M2-E1", "son.wav", "audio/wav")).toBe("m2-e1-son.wav");
    expect(() => nomMedia("M1-E1", "a.exe", "application/x-msdownload")).toThrow();
    for (const f of ["m1-e3-a.mp4", "x.webm", "a-b.mp3"]) expect(fichierMediaValide(f)).toBe(true);
    for (const f of ["../a.mp4", "a/b.mp4", "A.mp4", "a.exe", "", ".mp4"]) expect(fichierMediaValide(f), f).toBe(false);
    expect(Object.values(TYPES_MEDIA).map((t) => t.ext)).toEqual(expect.arrayContaining(["mp4", "webm", "mp3", "m4a", "ogg", "wav"]));
    expect(TAILLE_MAX_MEDIA).toBe(50 * 1024 * 1024);
  });

  it("la politique de sécurité du lecteur n'autorise que ses fichiers et le stockage des médias", () => {
    const csp = cspLecteur("https://projet.supabase.co");
    expect(csp).toContain("media-src 'self' blob: https://projet.supabase.co");
    expect(csp).toContain("connect-src 'none'");
    expect(cspLecteur(null)).toContain("media-src 'self' blob:;");
  });

  it("le paquet inclut les médias déposés sous medias/, listés au manifeste", async () => {
    const { scenario, lignes } = moduleComplet();
    const l = avec(lignes, 2, { activite: media("m1-e3-temoignage.mp4"), contenu: { ...lignes[2].contenu, duree_media_min: 1 } });
    const cours = assemblerCours({
      id: "12345678-aaaa-4bbb-8ccc-1234567890ab", titre: "AO", objectifs: ["Décider", "Chiffrer"], prerequis: [], storyboard: scenario, ecrans: l,
      mentions: MENTIONS, assistance: ASSISTANCE, seuil: 80, essais: 2, motsParMinute: 200, apercu: false,
    });
    expect(fichiersMedias(cours)).toEqual(["m1-e3-temoignage.mp4"]);
    expect(controlesExport(cours).some((c) => c.message.includes("sans fichier déposé"))).toBe(false);
    const zip = unzipSync(await paquetScorm12(cours, { "m1-e3-temoignage.mp4": new Uint8Array([1, 2, 3]) }));
    expect(Array.from(zip["medias/m1-e3-temoignage.mp4"])).toEqual([1, 2, 3]);
    expect(strFromU8(zip["imsmanifest.xml"])).toContain('<file href="medias/m1-e3-temoignage.mp4"/>');
    expect(strFromU8(zip["index.html"])).toContain('"base":"medias/"');
  });
});

describe("relecture critique", () => {
  const brute: RelectureIA = {
    synthese: "Solide, à resserrer.",
    dehaene: [
      { pilier: "retour", note: 7, constat: "c", a_ameliorer: "" },
      { pilier: "attention", note: 0, constat: "c", a_ameliorer: "a" },
      { pilier: "attention", note: 3, constat: "doublon", a_ameliorer: "" },
    ],
    alignement: { constat: "c", ecarts: [] },
    signature: [{ principe: "terrain", respecte: true, constat: "c" }, { principe: "maitrise", respecte: false, constat: "c" }],
    point_de_vue_metier: "m", point_de_vue_formateur: "f",
    test_interet: { verdict: "oui", justification: "j" }, test_difference: { verdict: "en_partie", justification: "j" },
    remarques: [
      ...Array.from({ length: 16 }, (_, i) => ({ ecran: "m1-e2", gravite: "mineure" as const, remarque: `r${i}`, proposition: "p" })),
      { ecran: "M9-E9", gravite: "majeure", remarque: "inconnu", proposition: "p" },
    ],
  };

  it("garde-fous : notes de 1 à 4, sans doublon, écrans connus, majeures d'abord, 15 au plus", () => {
    expect(RelectureIA.safeParse(brute).success).toBe(true);
    const r = verifierRelecture(brute, ["M1-E1", "M1-E2"]);
    expect(r.dehaene.map((d) => [d.pilier, d.note])).toEqual([["attention", 1], ["retour", 4]]);
    expect(r.signature.map((s) => s.principe)).toEqual(["maitrise", "terrain"]);
    expect(r.remarques).toHaveLength(15);
    expect(r.remarques[0]).toMatchObject({ gravite: "majeure", ecran: "" });
    expect(r.remarques[1].ecran).toBe("M1-E2");
  });

  it("le message à relire contient chaque écran, son activité et les contrôles déjà signalés", () => {
    const { scenario, lignes } = moduleComplet();
    const cours = assemblerCours({
      id: "12345678-aaaa-4bbb-8ccc-1234567890ab", titre: "AO", objectifs: ["Décider", "Chiffrer"], prerequis: [], storyboard: scenario, ecrans: lignes,
      mentions: MENTIONS, assistance: ASSISTANCE, seuil: 80, essais: 2, motsParMinute: 200, apercu: false,
    });
    const m = messageRelecture({ objectifs: ["Décider", "Chiffrer"], storyboard: scenario, ecrans: lignes, cours, controles: [{ niveau: "bloquant", rubrique: "ecrans", message: "Point déjà vu" }] });
    for (const x of lignes) expect(m).toContain(`[M${x.module}-E${x.ordre}]`);
    expect(m).toContain("Activité (Scénario à embranchements)");
    expect(m).toContain("[bloquant] Point déjà vu");
    expect(m).toContain("Le marché de la métropole (cas fictif)");
  });
});
