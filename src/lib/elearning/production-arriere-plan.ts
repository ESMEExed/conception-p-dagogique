import "server-only";
import { after } from "next/server";
import { headers } from "next/headers";
import { supabaseServeur } from "@/lib/supabase/server";
import { messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { ErreurElearning, relaisInterrompu } from "./donnees";
import { genererActivitesModule } from "./ia";
import { poursuivreProduction } from "./redaction-production";

/** Un module prend une à deux minutes : on n'en commence plus après 100 s (fonction de 300 s). */
const BUDGET_MS = 100_000;

/**
 * Poursuit la production des activités après la réponse (modèle de rédaction courant), en
 * passant la main à une nouvelle fonction tant qu'il reste des modules.
 */
export async function productionEnArrierePlan(id: string, lancement: string) {
  const supabase = await supabaseServeur();
  const m = await modeles(supabase);
  const h = await headers();
  const origine = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const cookie = h.get("cookie") ?? "";
  after(async () => {
    try {
      const { reste } = await poursuivreProduction(supabase, id, lancement, {
        modele: m.courant,
        budgetMs: BUDGET_MS,
        appel: genererActivitesModule,
        messageErreur: (e) => (e instanceof ErreurElearning ? e.message : messageErreurIA(e)),
      });
      if (reste) {
        const r = await fetch(`${origine}/api/elearning/${id}/production/poursuivre?lancement=${encodeURIComponent(lancement)}`, { method: "POST", headers: { cookie } }).catch(() => null);
        if (!r?.ok) await relaisInterrompu(supabase, id, lancement, "production", r ? `réponse ${r.status}` : "serveur injoignable");
      }
    } catch (e) {
      console.error("Production e-learning (relais) :", e);
    }
  });
}
