// Centre de notifications contre la base locale : créées par les déclencheurs (livrables,
// newsletter, veille, conception guidée, attribution), chacun ne voit que les siennes.
// Prérequis : Supabase local démarré, migrations appliquées, `npm run seed:dev`.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { connecter, service } from "./helpers";
import { FICHE_IA_300 } from "@/lib/fiche/exemples";
import { creerProgramme } from "@/lib/programmes";
import { chargerNotifications, marquerLues } from "@/lib/notifications";

let concepteur: SupabaseClient, lecteur: SupabaseClient, formateur: SupabaseClient;
let idConcepteur: string, idFormateur: string, programmeId: string;
const debut = new Date().toISOString();
const ids: string[] = [];

const miennes = async (c: SupabaseClient) =>
  ((await c.from("notifications").select("id, type, titre, message, lien, lue_le").gte("created_at", debut).order("created_at")).data ?? []);

beforeAll(async () => {
  [concepteur, lecteur, formateur] = await Promise.all(["concepteur", "lecteur", "formateur"].map((r) => connecter(`${r}@esme-forge.test`)));
  idConcepteur = (await concepteur.auth.getUser()).data.user!.id;
  idFormateur = (await formateur.auth.getUser()).data.user!.id;
  programmeId = await creerProgramme(concepteur, { ...FICHE_IA_300, duree_jours: 1, titre: "TEST NOTIF Exploitez l’IA générative" }, {
    auteur: idConcepteur, origine: "libre", motif: "Test notifications",
  });
});

afterAll(async () => {
  await service.from("programmes").delete().like("titre", "TEST NOTIF%");
  await service.from("newsletters").delete().like("titre", "TEST NOTIF%");
  if (ids.length) await service.from("veille_executions").delete().in("id", ids);
  await service.from("notifications").delete().gte("created_at", debut);
});

describe("notifications créées par la base", () => {
  it("support prêt, puis exercices en échec : prévient celui qui a lancé, avec le lien", async () => {
    const { data: l } = await service.from("programme_livrables")
      .insert([
        { programme_id: programmeId, type: "support", statut: "en_redaction", cree_par: idConcepteur },
        { programme_id: programmeId, type: "exercices", statut: "en_redaction", cree_par: idConcepteur },
      ]).select("id, type");
    const support = l!.find((x) => x.type === "support")!.id, exercices = l!.find((x) => x.type === "exercices")!.id;
    await service.from("programme_livrables").update({ parties: [] }).eq("id", support); // sans changement de statut : rien
    expect(await miennes(concepteur)).toHaveLength(0);
    await service.from("programme_livrables").update({ statut: "pret" }).eq("id", support);
    await service.from("programme_livrables").update({ statut: "echec", erreur: "Délai dépassé" }).eq("id", exercices);
    const n = await miennes(concepteur);
    expect(n).toMatchObject([
      { type: "pret", titre: "Support de cours prêt", message: "TEST NOTIF Exploitez l’IA générative", lien: `/programmes/${programmeId}/support`, lue_le: null },
      { type: "echec", titre: "Exercices : la rédaction a échoué", lien: `/programmes/${programmeId}/exercices` },
    ]);
    expect(n[1].message).toContain("Délai dépassé");
    // Chacun ne voit que les siennes
    expect(await miennes(lecteur)).toHaveLength(0);
  });

  it("newsletter rédigée par la tâche planifiée : toute l'équipe est prévenue, pas le formateur", async () => {
    const { data: nl } = await service.from("newsletters")
      .insert({ titre: "TEST NOTIF Newsletter de décembre", periode_debut: "2026-11-01", periode_fin: "2026-11-30", statut: "en_redaction", cree_par: null })
      .select("id").single();
    await service.from("newsletters").update({ statut: "brouillon" }).eq("id", nl!.id);
    const { count: equipe } = await service.from("profils").select("id", { count: "exact", head: true }).in("role", ["admin", "concepteur"]).eq("actif", true);
    const { data: recues } = await service.from("notifications").select("profil_id").eq("lien", `/newsletters/${nl!.id}`);
    expect(recues).toHaveLength(equipe!);
    expect(recues!.some((r) => r.profil_id === idFormateur)).toBe(false);
  });

  it("veille lancée à la main, conception guidée terminée ou en erreur, formation attribuée", async () => {
    const { data: v } = await service.from("veille_executions").insert({ declencheur: "manuel", flux: "reglementaire", lance_par: idConcepteur }).select("id").single();
    ids.push(v!.id);
    await service.from("veille_executions").update({ statut: "sans_source", message: "Aucun fait sourcé" }).eq("id", v!.id);

    const { data: etapes, error: e } = await service.from("pipeline_etapes")
      .insert([1, 2].map((o) => ({ programme_id: programmeId, etape: `TEST${o}`, ordre: o, statut: "en_cours", lance_par: idConcepteur })))
      .select("id, ordre");
    if (!etapes) throw new Error(`insertion des étapes impossible : ${e?.message}`);
    etapes.sort((a, b) => a.ordre - b.ordre);
    await service.from("pipeline_etapes").update({ statut: "erreur", erreur: "Sortie invalide" }).eq("id", etapes![0].id);
    await service.from("pipeline_etapes").update({ statut: "termine" }).eq("id", etapes![1].id); // l'autre est en erreur : pas « terminée »
    await service.from("pipeline_etapes").update({ statut: "termine" }).eq("id", etapes![0].id);

    await service.from("programme_formateurs").insert({ programme_id: programmeId, profil_id: idFormateur });

    const titres = (await miennes(concepteur)).map((x) => x.titre);
    expect(titres).toContain("Veille : aucune source retenue");
    expect(titres).toContain("Conception guidée : une étape a échoué");
    expect(titres.filter((t) => t === "Conception guidée terminée")).toHaveLength(1);
    expect(await miennes(formateur)).toMatchObject([{ type: "info", titre: "Une formation vous est attribuée", lien: `/programmes/${programmeId}` }]);
  });
});

describe("lecture et droits", () => {
  it("compte les non lues, marque comme lu, et rien d'autre ne se modifie", async () => {
    const avant = await chargerNotifications(concepteur);
    expect(avant.nonLues).toBeGreaterThanOrEqual(5);
    const premiere = avant.notifications[0];
    expect(await marquerLues(concepteur, [premiere.id])).toBe(true);
    expect((await chargerNotifications(concepteur)).nonLues).toBe(avant.nonLues - 1);

    const { error: titre } = await concepteur.from("notifications").update({ titre: "Piratée" }).eq("id", premiere.id);
    expect(titre).not.toBeNull();
    const { error: insertion } = await concepteur.from("notifications").insert({ profil_id: idConcepteur, type: "info", titre: "Fausse" });
    expect(insertion).not.toBeNull();
    const { error: rpc } = await concepteur.rpc("notifier", { p_profil: idConcepteur, p_type: "info", p_titre: "x", p_message: "", p_lien: null });
    expect(rpc).not.toBeNull();
    // Le lecteur ne peut pas marquer celles d'un autre
    await lecteur.from("notifications").update({ lue_le: new Date().toISOString() }).eq("profil_id", idConcepteur);
    expect((await chargerNotifications(concepteur)).nonLues).toBe(avant.nonLues - 1);

    await marquerLues(concepteur);
    expect((await chargerNotifications(concepteur)).nonLues).toBe(0);
  });

  it("un lien externe est refusé par la base", async () => {
    const { error } = await service.from("notifications").insert({ profil_id: idConcepteur, type: "info", titre: "x", lien: "//exemple.fr" });
    expect(error).not.toBeNull();
  });
});
