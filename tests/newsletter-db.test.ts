// Newsletter contre la base locale : rédaction simulée (pas d'appel à l'API), visibilité
// par rôle, corrigé caché, score calculé par la base, une seule participation.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { creerNewsletter, NewsletterImpossible, ouvrirRedaction, poursuivreRedaction } from "@/lib/newsletter/newsletter";
import type { NewsletterGeneree } from "@/lib/newsletter/regles";
import { connecter, service } from "./helpers";

let concepteur: SupabaseClient, formateur: SupabaseClient, lecteur: SupabaseClient;
let id: string;
const URL_TEST = "https://www.legifrance.gouv.fr/jorf/id/NEWSLETTER-TEST";
const DEBUT = "2001-01-01";
const FIN = "2001-03-31";

const redaction = async (d: { notes: { repere: string }[] }): Promise<{ sortie: NewsletterGeneree; modele: string }> => ({
  modele: "modele-test",
  sortie: {
    titre: "TEST newsletter",
    edito: "Édito.",
    rubriques: [{ titre: "Qualiopi", texte: "Un changement d’indicateur.", sources: [d.notes[0].repere] }],
    quiz: Array.from({ length: 5 }, (_, i) => ({ question: `Question ${i + 1}`, choix: ["A", "B", "C"], bonne: i % 3, explication: "Voir la rubrique." })),
  },
});

beforeAll(async () => {
  [concepteur, formateur, lecteur] = await Promise.all(["concepteur", "formateur", "lecteur"].map((r) => connecter(`${r}@esme-forge.test`)));
  const { data: note, error } = await service
    .from("veille_notes")
    // Créée « sans source » puis complétée : chaque requête est une transaction distincte
    .insert({ flux: "qualite", titre: "TEST newsletter note", resume: "Résumé", date_veille: "2001-02-15", aucune_source: true })
    .select("id")
    .single();
  if (error) throw error;
  await service.from("veille_sources").insert({ note_id: note.id, fait: "Indicateur modifié", url: URL_TEST, titre: "Légifrance" });
  await service.from("veille_notes").update({ aucune_source: false }).eq("id", note.id);
});

afterAll(async () => {
  await service.from("newsletters").delete().like("titre", "TEST newsletter%");
  await service.from("newsletters").delete().in("periode_debut", ["1990-01-01", DEBUT]).neq("statut", "publiee");
  await service.from("veille_notes").delete().eq("titre", "TEST newsletter note");
});

describe("rédaction d'un numéro", () => {
  it("refuse une période sans veille et passe le numéro en échec avec le motif", async () => {
    const periode = { debut: "1990-01-01", fin: "1990-03-31" };
    const ouvert = await ouvrirRedaction(concepteur, periode);
    const { data: avant } = await concepteur.from("newsletters").select("statut").eq("id", ouvert).single();
    expect(avant!.statut).toBe("en_redaction");
    await expect(poursuivreRedaction(concepteur, ouvert, periode, { modele: "m", rediger: redaction })).rejects.toBeInstanceOf(NewsletterImpossible);
    const { data } = await concepteur.from("newsletters").select("statut, erreur").eq("id", ouvert).single();
    expect(data!.statut).toBe("echec");
    expect(data!.erreur).toMatch(/Aucune note de veille/);
  });

  it("enregistre un brouillon sourcé et range le corrigé à part", async () => {
    ({ id } = await creerNewsletter(concepteur, { debut: DEBUT, fin: FIN }, { modele: "m", rediger: redaction }));
    const { data } = await concepteur.from("newsletters").select("statut, rubriques, quiz").eq("id", id).single();
    expect(data!.statut).toBe("brouillon");
    expect(data!.rubriques[0].sources[0].url).toBe(URL_TEST);
    expect(data!.quiz[0]).not.toHaveProperty("bonne");
  });
});

describe("visibilité et quiz", () => {
  it("cache le brouillon aux formateurs", async () => {
    const { data } = await formateur.from("newsletters").select("id").eq("id", id);
    expect(data).toEqual([]);
  });

  it("refuse la publication par un formateur ou un lecteur", async () => {
    for (const c of [formateur, lecteur]) {
      const { data } = await c.from("newsletters").update({ statut: "publiee" }).eq("id", id).select("id");
      expect(data ?? []).toEqual([]);
    }
  });

  it("montre le numéro publié, pas le corrigé avant réponse", async () => {
    await concepteur.from("newsletters").update({ statut: "publiee", publiee_le: new Date().toISOString() }).eq("id", id);
    const { data } = await formateur.from("newsletters").select("id").eq("id", id);
    expect(data).toHaveLength(1);
    const { data: corr } = await formateur.from("newsletter_corriges").select("reponses").eq("newsletter_id", id);
    expect(corr).toEqual([]);
    const { error } = await formateur.rpc("corrige_quiz", { p_newsletter: id });
    expect(error?.message).toMatch(/après avoir répondu/);
  });

  it("interdit d'écrire soi-même son score", async () => {
    const { data: moi } = await formateur.auth.getUser();
    const { error } = await formateur.from("newsletter_reponses").insert({ newsletter_id: id, profil_id: moi.user!.id, reponses: [0], score: 5, total: 5 });
    expect(error).not.toBeNull();
  });

  it("calcule le score dans la base et n'accepte qu'une participation", async () => {
    const incomplet = await formateur.rpc("repondre_quiz", { p_newsletter: id, p_reponses: [0, 1] });
    expect(incomplet.error?.message).toMatch(/toutes les questions/);

    // Bonnes réponses : 0, 1, 2, 0, 1 → trois justes sur cinq
    const { data, error } = await formateur.rpc("repondre_quiz", { p_newsletter: id, p_reponses: [0, 1, 2, 2, 2] });
    expect(error).toBeNull();
    expect(data).toEqual([{ score: 3, total: 5 }]);

    const encore = await formateur.rpc("repondre_quiz", { p_newsletter: id, p_reponses: [0, 1, 2, 0, 1] });
    expect(encore.error?.message).toMatch(/déjà répondu/);

    const { data: corr } = await formateur.rpc("corrige_quiz", { p_newsletter: id });
    expect(corr).toHaveLength(5);
  });

  it("donne le suivi à l'équipe et à chacun ses propres réponses", async () => {
    const { data: equipe } = await concepteur.from("newsletter_reponses").select("score").eq("newsletter_id", id);
    expect(equipe).toEqual([{ score: 3 }]);
    const { data: autre } = await lecteur.from("newsletter_reponses").select("score").eq("newsletter_id", id);
    expect(autre).toEqual([]);
  });
});
