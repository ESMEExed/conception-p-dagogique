// Étape 4 : import de bout en bout contre la base locale (RLS de l'utilisateur).
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { apercu, chargerImport, deposerFichier, enregistrerParametrage, executerImport } from "@/lib/import/import";
import { connecter, service } from "./helpers";

const CSV = [
  "Catalogue TEST;;;;",
  "Réf.;Formation;Public;Durée (j);Programme",
  ";TEST Import Pilotez vos agents IA;Chefs de projet;2;Module 1 : cadrage\nModule 2 : pilotage",
  ";A. PRENDRE EN MAIN L'IA;;;",
  "IA 300;TEST Import doublon de réf.;Tous;½ journée;",
  ";TEST Import Pilotez vos agents IA;Chefs de projet;1;",
]
  .map((l) => l.split(";").map((c) => (c.includes("\n") ? `"${c}"` : c)).join(";"))
  .join("\n");

let concepteur: SupabaseClient, formateur: SupabaseClient;
let importId: string;
let auteur: string;

beforeAll(async () => {
  [concepteur, formateur] = await Promise.all([connecter("concepteur@esme-forge.test"), connecter("formateur@esme-forge.test")]);
  auteur = (await concepteur.auth.getUser()).data.user!.id;
  importId = await deposerFichier(concepteur, "TEST import.csv", new TextEncoder().encode(CSV));
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST Import%");
  await service.from("imports").delete().like("fichier", "TEST%");
});

describe("import de programmes", () => {
  it("enregistre les lignes lues sous l'en-tête, sans le fichier", async () => {
    const imp = (await chargerImport(concepteur, importId))!;
    expect(imp.type).toBe("csv");
    expect(imp.parametrage.feuilles[0]).toMatchObject({ entete: 1, nb: 4 });
    expect(imp.parametrage.correspondances).toMatchObject({ Formation: "titre", Public: "public_cible", "Durée (j)": "duree" });
    expect(imp.lignes.map((l) => l.numero)).toEqual([3, 4, 5, 6]);
  });

  it("l'aperçu signale intertitres, doublons et thématique manquante", async () => {
    let imp = (await chargerImport(concepteur, importId))!;
    const sansDefaut = await apercu(concepteur, imp);
    expect(sansDefaut.map((a) => a.conversion.statut)).toEqual(["erreur", "ignoree", "pret", "erreur"]);

    await enregistrerParametrage(concepteur, imp, imp.parametrage.correspondances, { thematique: "IA", catalogue: "niche", modalite: "Présentiel" });
    imp = (await chargerImport(concepteur, importId))!;
    const lignes = await apercu(concepteur, imp);
    expect(lignes.map((a) => a.conversion.statut)).toEqual(["pret", "ignoree", "pret", "pret"]);
    expect(lignes[2].doublon).toMatch(/IA 300 déjà présente/); // programme IA 300 du jeu de démonstration
    expect(lignes[3].doublon).toMatch(/en double dans le fichier/);
  });

  it("crée les programmes en brouillon et rend compte de chaque ligne", async () => {
    const imp = (await chargerImport(concepteur, importId))!;
    const bilan = await executerImport(concepteur, imp, new Set([3, 4, 5, 6]), auteur);
    expect(bilan).toEqual({ crees: 1, ignorees: 3, erreurs: 0 });

    const apres = (await chargerImport(concepteur, importId))!;
    expect(apres.statut).toBe("importe");
    const creee = apres.lignes.find((l) => l.numero === 3)!;
    expect(creee.statut).toBe("cree");
    const { data: p } = await concepteur
      .from("programmes")
      .select("ref, statut, origine, catalogue, duree_jours, version_courante, programme_sections(type, contenu), versions(numero)")
      .eq("id", creee.objetId!)
      .single();
    expect(p).toMatchObject({ statut: "brouillon", origine: "import", catalogue: "niche", duree_jours: 2, version_courante: 1 });
    expect(p!.ref).toMatch(/^IA \d{3}X\d+$/); // code ESME : code de base + X + numéro
    expect(p!.versions).toHaveLength(1);
    const prog = p!.programme_sections.find((s: { type: string }) => s.type === "programme")!.contenu as { valeur: { points: unknown[] }[] };
    expect(prog.valeur[0].points).toHaveLength(2);
    const note = p!.programme_sections.find((s: { type: string }) => s.type === "note_conception")!.contenu as { valeur: string };
    expect(note.valeur).toMatch(/Importé depuis « TEST import\.csv », ligne 3/);
  });

  it("ne recrée jamais une ligne déjà importée", async () => {
    const imp = (await chargerImport(concepteur, importId))!;
    const bilan = await executerImport(concepteur, imp, new Set([3]), auteur);
    expect(bilan.crees).toBe(0);
    const { count } = await service.from("programmes").select("id", { count: "exact", head: true }).like("titre", "TEST Import Pilotez%");
    expect(count).toBe(1);
  });

  it("un formateur ne voit ni ne crée d'import", async () => {
    const { data } = await formateur.from("imports").select("id").eq("id", importId);
    expect(data).toEqual([]);
    await expect(deposerFichier(formateur, "TEST formateur.csv", new TextEncoder().encode(CSV))).rejects.toThrow();
  });
});
