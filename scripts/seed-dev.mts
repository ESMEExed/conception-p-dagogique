// Crée les comptes de démonstration (un par rôle) sur l'instance Supabase locale.
// Usage : npm run seed:dev   (lit .env.local)
import { createClient } from "@supabase/supabase-js";
import { FICHE_IA_300 } from "../src/lib/fiche/exemples.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis (.env.local).");
  process.exit(1);
}
if (!/127\.0\.0\.1|localhost/.test(url) && process.env.SEED_FORCE !== "1") {
  console.error("Refus : ce script ne crée des comptes de démonstration qu'en local (SEED_FORCE=1 pour forcer).");
  process.exit(1);
}

export const COMPTES_DEMO = [
  { email: "admin@esme-forge.test", nom: "Admin démo", role: "admin" },
  { email: "concepteur@esme-forge.test", nom: "Concepteur démo", role: "concepteur" },
  { email: "formateur@esme-forge.test", nom: "Formateur démo", role: "formateur" },
  { email: "lecteur@esme-forge.test", nom: "Lecteur démo", role: "lecteur" },
] as const;
const MOT_DE_PASSE_DEMO = "forge-demo-2027";

const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

async function assurerCompte(email: string, nom: string, role: string) {
  const { data: liste } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const existant = liste?.users.find((u) => u.email === email);
  if (existant) {
    await admin.auth.admin.updateUserById(existant.id, { app_metadata: { role } });
    await admin.from("profils").update({ role, nom }).eq("id", existant.id);
    return "mis à jour";
  }
  const { error } = await admin.auth.admin.createUser({
    email,
    password: MOT_DE_PASSE_DEMO,
    email_confirm: true,
    app_metadata: { role },
    user_metadata: { nom },
  });
  if (error) throw error;
  return "créé";
}

for (const c of COMPTES_DEMO) {
  console.log(`${c.role.padEnd(11)} ${c.email} : ${await assurerCompte(c.email, c.nom, c.role)}`);
}
const adminEmail = process.env.ADMIN_EMAIL;
if (adminEmail) console.log(`admin       ${adminEmail} : ${await assurerCompte(adminEmail, "Administratrice", "admin")}`);
console.log(`\nMot de passe des comptes de démonstration (local uniquement) : ${MOT_DE_PASSE_DEMO}`);

// Quelques objets de démonstration pour illustrer la cartographie (local uniquement)
const { count } = await admin.from("programmes").select("*", { count: "exact", head: true }).like("titre", "%(démo)");
if (!count) {
  await admin.from("programmes").insert({
    titre: "Pilotez vos projets industriels avec l'IA générative (démo)", thematique: "IA", statut: "brouillon",
  });
  await admin.from("idees").insert([
    { titre: "Cyber-résilience des réseaux énergétiques (démo)", thematique: "CYB", catalogue: "niche",
      enjeu: "Cybersécurité et résilience", score_total: 82 },
    { titre: "Orchestrer des agents IA pour ingénieurs (démo)", thematique: "IA", catalogue: "niche",
      enjeu: "IA et transformation numérique", score_total: 88 },
  ]);
  console.log("Objets de démonstration ajoutés (1 programme, 2 idées).");
}

// Idées de démonstration notées sur les six critères (étape 5). Les deux idées « démo » sans
// détail des notes des premières versions sont remplacées.
const { count: ideesNotees } = await admin.from("idees").select("*", { count: "exact", head: true }).eq("titre", "IA générative pour chefs de projet industriels (démo)");
if (!ideesNotees) {
  await admin.from("idees").delete().like("titre", "%(démo)");
  const n = (a: number, d: number, u: number, df: number, f: number, fi: number) =>
    [["alignement", a], ["demande", d], ["urgence", u], ["differenciation", df], ["faisabilite", f], ["financabilite", fi]]
      .map(([critere, note]) => ({ critere, note, justification: "" }));
  const demos = [
    { idee: { titre: "IA générative pour chefs de projet industriels (démo)", description: "Intégrer les assistants d’IA générative dans le cadrage, le pilotage et le reporting des projets industriels.", catalogue: "socle", enjeu: "IA et transformation numérique", secteur: "Industrie", thematique: "IA", public_cible: "Chefs de projet, PMO et responsables de programmes industriels", dispositifs: ["inter", "intra"], duree_indicative: "2 jours", arguments: [{ texte: "Les chefs de projet industriels utilisent déjà des assistants IA sans cadre commun.", note_ids: [] }, { texte: "Le catalogue couvre l’IA pour managers (IA 300) mais pas le pilotage de projet outillé par l’IA.", note_ids: [] }, { texte: "Format court, finançable en inter comme en intra.", note_ids: [] }], risques: ["Outils qui évoluent vite : contenu à mettre à jour chaque semestre"] }, notes: n(18, 17, 7, 11, 14, 12) },
    { idee: { titre: "Cyber-résilience des réseaux énergétiques (démo)", description: "Comprendre les menaces sur les réseaux électriques intelligents et piloter un plan de résilience.", catalogue: "niche", enjeu: "Cybersécurité et résilience", secteur: "Énergie et environnement", thematique: "CYB", public_cible: "Responsables sûreté, exploitants de réseaux", dispositifs: ["intra"], duree_indicative: "2 jours", arguments: [{ texte: "NIS2 étend les obligations aux opérateurs d’énergie.", note_ids: [] }, { texte: "Croisement rare entre cybersécurité et smart grids.", note_ids: [] }, { texte: "Intervenants experts disponibles dans le réseau ESME.", note_ids: [] }], risques: ["Public restreint", "Intervenants très demandés"] }, notes: n(17, 13, 14, 13, 11, 10) },
    { idee: { titre: "Orchestrer des agents IA pour ingénieurs (démo)", description: "Concevoir, superviser et évaluer des agents IA qui automatisent des tâches d’ingénierie.", catalogue: "niche", enjeu: "IA et transformation numérique", secteur: "Numérique et technologies", thematique: "IA", public_cible: "Ingénieurs et responsables techniques", dispositifs: ["inter", "intra"], duree_indicative: "3 jours", arguments: [{ texte: "La signature vise à faire des ingénieurs des orchestrateurs d’agents IA.", note_ids: [] }, { texte: "Très peu d’offres de formation sur le sujet.", note_ids: [] }, { texte: "Prolonge IA 300 pour un public technique.", note_ids: [] }], risques: ["Sujet très mouvant"] }, notes: n(19, 15, 6, 14, 12, 10) },
    { idee: { titre: "Maintenance de lignes de production robotisées (démo)", description: "Diagnostic et maintenance de premier niveau sur cellules robotisées, avec travaux pratiques sur machine.", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie", thematique: "PROJ", public_cible: "Techniciens de maintenance", dispositifs: ["poei", "inter"], duree_indicative: "4 jours", arguments: [{ texte: "Pénurie de techniciens de maintenance robotique.", note_ids: [] }, { texte: "Éligible POEI.", note_ids: [] }, { texte: "Demande régulière des industriels franciliens.", note_ids: [] }], risques: ["Suppose un plateau technique : via partenaire / site employeur"], alerte_plateau: true }, notes: n(12, 16, 8, 8, 4, 13) },
    { idee: { titre: "Excel et Power BI pour managers (démo)", description: "Tableaux de bord bureautiques pour le suivi d’activité.", catalogue: "socle", enjeu: "Performance industrielle", secteur: "Industrie", thematique: "", public_cible: "Managers", dispositifs: ["inter"], duree_indicative: "2 jours", arguments: [], risques: [], statut: "rejetee", motif_rejet: "Thématique hors périmètre : bureautique." }, notes: n(4, 14, 2, 3, 12, 12) },
  ];
  for (const d of demos) {
    const { error } = await admin.rpc("sauver_idee", { p_id: null, p_idee: d.idee, p_scores: d.notes, p_notes: [] });
    if (error) throw new Error(`Idée de démonstration : ${error.message}`);
  }
  console.log(`Idées de démonstration notées ajoutées (${demos.length}).`);
}

// Fiche de référence : IA 300 transcrite du catalogue 2027 (p. 34). Elle sert à comparer
// le rendu Forge (écran, PDF, Word) à la fiche imprimée ; ce n'est pas une génération IA.
const { count: refRendu } = await admin.from("programmes").select("*", { count: "exact", head: true }).eq("ref", "IA 300");
if (!refRendu) {
  const f = FICHE_IA_300;
  const { data: p, error } = await admin.from("programmes").insert({
    ref: "IA 300", thematique: f.thematique, titre: f.titre, duree_jours: f.duree_jours, duree_heures: f.duree_jours * 7,
    modalite: f.modalite, catalogue: f.catalogue, dispositifs: f.dispositifs, statut: "publie", origine: "import",
    version_courante: 1,
  }).select("id").single();
  if (error) throw error;
  const types = ["public_cible", "objectif_general", "objectifs", "prerequis", "methodes", "programme", "les_plus", "plateau_technique", "note_conception"] as const;
  await admin.from("programme_sections").insert(types.map((type, ordre) => ({ programme_id: p.id, type, ordre, contenu: { valeur: f[type] } })));
  await admin.from("versions").insert({ programme_id: p.id, numero: 1, snapshot: f, motif: "Transcription du catalogue 2027 (p. 34)" });
  console.log("Fiche de référence IA 300 ajoutée.");
}

// Notes de veille de démonstration (étape 6) : faits vérifiables sur des textes officiels (EUR-Lex),
// plus une note « aucune source » pour montrer ce cas. Saisies comme des notes manuelles.
const { count: veilleDemo } = await admin.from("veille_notes").select("*", { count: "exact", head: true }).like("titre", "%(démo)");
if (!veilleDemo) {
  const eurlex = (eli: string, titre: string) => ({ url: `https://eur-lex.europa.eu/eli/${eli}/oj`, titre, extrait_cite: "" });
  const notes = [
    {
      note: { flux: "reglementaire", titre: "NIS 2 : l’énergie parmi les secteurs hautement critiques (démo)", thematique: "CYB", date_publication: "2022-12-27",
        resume: "La directive NIS 2 élargit les obligations de cybersécurité, notamment aux opérateurs d’énergie. Les entreprises concernées doivent former leurs dirigeants et leurs équipes à la gestion des risques cyber : un besoin direct pour des formations courtes en intra.",
        tags_enjeux: ["Cybersécurité et résilience"], tags_secteurs: ["Énergie et environnement"], tags_metiers: ["responsable sûreté", "exploitant de réseau"], tags_dispositifs: ["intra", "inter"] },
      sources: [
        { fait: "La directive (UE) 2022/2555 du 14 décembre 2022 (NIS 2) établit des mesures en vue d’un niveau élevé commun de cybersécurité dans l’Union ; l’énergie figure parmi les secteurs hautement critiques de son annexe I.", ...eurlex("dir/2022/2555", "Directive (UE) 2022/2555 (NIS 2) – EUR-Lex") },
        { fait: "Les États membres devaient transposer la directive au plus tard le 17 octobre 2024.", ...eurlex("dir/2022/2555", "Directive (UE) 2022/2555 (NIS 2) – EUR-Lex") },
      ],
    },
    {
      note: { flux: "reglementaire", titre: "Règlement européen sur l’IA : obligation de maîtrise de l’IA (démo)", thematique: "IA", date_publication: "2024-07-12",
        resume: "Le règlement sur l’intelligence artificielle impose aux fournisseurs et aux déployeurs de systèmes d’IA de garantir un niveau suffisant de maîtrise de l’IA chez leur personnel. Les entreprises industrielles qui déploient des outils d’IA doivent donc former leurs équipes.",
        tags_enjeux: ["IA et transformation numérique"], tags_secteurs: ["Industrie", "Numérique et technologies"], tags_metiers: ["chef de projet", "manager technique"], tags_dispositifs: ["inter", "intra"] },
      sources: [
        { fait: "Le règlement (UE) 2024/1689 du 13 juin 2024 établit des règles harmonisées concernant l’intelligence artificielle.", ...eurlex("reg/2024/1689", "Règlement (UE) 2024/1689 sur l’IA – EUR-Lex") },
        { fait: "Son article 4 demande aux fournisseurs et déployeurs de prendre des mesures pour garantir un niveau suffisant de maîtrise de l’IA de leur personnel ; cette disposition s’applique depuis le 2 février 2025.", ...eurlex("reg/2024/1689", "Règlement (UE) 2024/1689 sur l’IA – EUR-Lex") },
      ],
    },
    {
      note: { flux: "sectorielle", titre: "CSRD : publier des informations de durabilité (démo)", thematique: "ENRJ", date_publication: "2022-12-16",
        resume: "La CSRD impose aux entreprises concernées de publier des informations de durabilité, dont leurs émissions et leurs plans de transition. Les fonctions techniques sont sollicitées pour mesurer et réduire les consommations d’énergie.",
        tags_enjeux: ["Transition énergétique"], tags_secteurs: ["Énergie et environnement", "Industrie"], tags_metiers: ["responsable énergie"], tags_dispositifs: ["inter"] },
      sources: [
        { fait: "La directive (UE) 2022/2464 du 14 décembre 2022 (CSRD) modifie les règles de publication d’informations en matière de durabilité par les entreprises.", ...eurlex("dir/2022/2464", "Directive (UE) 2022/2464 (CSRD) – EUR-Lex") },
      ],
    },
    {
      note: { flux: "metiers", titre: "Veille métiers : aucune source vérifiable (démo)", thematique: null, aucune_source: true,
        resume: "Aucune source vérifiable n’a été trouvée pour ce flux lors de cette recherche. Aucun fait n’est rapporté.",
        tags_enjeux: [], tags_secteurs: [], tags_metiers: [], tags_dispositifs: [] },
      sources: [],
    },
  ];
  for (const d of notes) {
    const { data: id, error } = await admin.rpc("enregistrer_note_veille", { p_note: d.note, p_sources: d.sources });
    if (error) throw new Error(`Note de veille de démonstration : ${error.message}`);
    // L'idée « cyber-résilience » s'appuie sur la note NIS 2
    if (d.note.thematique === "CYB") {
      const { data: idee } = await admin.from("idees").select("id").eq("titre", "Cyber-résilience des réseaux énergétiques (démo)").maybeSingle();
      if (idee) await admin.from("idee_notes").insert({ idee_id: idee.id, note_id: id });
    }
  }
  console.log(`Notes de veille de démonstration ajoutées (${notes.length}).`);
}
