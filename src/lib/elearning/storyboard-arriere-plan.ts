import "server-only";
import { after } from "next/server";
import { headers } from "next/headers";
import { supabaseServeur } from "@/lib/supabase/server";
import { messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { ErreurElearning, relaisInterrompu } from "./donnees";
import { genererEcransModule, genererScenario } from "./ia";
import { poursuivreStoryboard } from "./redaction-storyboard";

/** Un module prend une à trois minutes : on n'en commence plus après 100 s (fonction de 300 s). */
const BUDGET_MS = 100_000;

/**
 * Poursuit la rédaction du storyboard après la réponse. Une fonction serveur dure au plus
 * 5 minutes : s'il reste des modules, elle passe la main à la suivante (même session), si bien
 * que la rédaction continue même si la personne quitte la page.
 */
export async function storyboardEnArrierePlan(id: string, lancement: string) {
  const supabase = await supabaseServeur();
  const m = await modeles(supabase);
  const h = await headers();
  const origine = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const cookie = h.get("cookie") ?? "";
  after(async () => {
    try {
      const { reste, suite } = await poursuivreStoryboard(supabase, id, lancement, {
        modele: m.conception,
        modeleEcrans: m.courant,
        budgetMs: BUDGET_MS,
        appels: { scenario: genererScenario, ecrans: genererEcransModule },
        messageErreur: (e) => (e instanceof ErreurElearning ? e.message : messageErreurIA(e)),
      });
      if (suite === "production") {
        // Mode simple : les écrans sont écrits, la production des activités prend le relais.
        const r = await fetch(`${origine}/api/elearning/${id}/production/poursuivre?lancement=${encodeURIComponent(lancement)}`, { method: "POST", headers: { cookie } }).catch(() => null);
        if (!r?.ok) await relaisInterrompu(supabase, id, lancement, "production", r ? `réponse ${r.status}` : "serveur injoignable");
      } else if (reste) {
        const r = await fetch(`${origine}/api/elearning/${id}/storyboard/poursuivre?lancement=${encodeURIComponent(lancement)}`, { method: "POST", headers: { cookie } }).catch(() => null);
        if (!r?.ok) await relaisInterrompu(supabase, id, lancement, "storyboard", r ? `réponse ${r.status}` : "serveur injoignable");
      }
    } catch (e) {
      console.error("Storyboard e-learning (relais) :", e);
    }
  });
}
