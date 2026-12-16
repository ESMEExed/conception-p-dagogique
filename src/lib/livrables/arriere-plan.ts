import "server-only";
import { after } from "next/server";
import { headers } from "next/headers";
import { supabaseServeur } from "@/lib/supabase/server";
import { messageErreurIA } from "@/lib/ia/client";
import { appelerPartie } from "@/lib/ia/generer-livrable";
import { modeles } from "@/lib/programmes";
import { poursuivreLivrables } from "./livrables";

/** Une partie prend une à trois minutes : on n'en commence plus une après 100 s (fonction de 300 s). */
const BUDGET_MS = 100_000;

/**
 * Poursuit la rédaction après la réponse, sans bloquer l'écran. Une fonction serveur dure au
 * plus 5 minutes : s'il reste des modules, elle passe la main à la suivante (même session),
 * si bien que la génération continue même si l'utilisateur quitte la page.
 */
/*
 * Modèle « tâches courantes » (Sonnet) : la conception pédagogique (fiche, déroulé) est faite
 * en amont avec le modèle de conception ; ici il s'agit de rédiger à partir de ce plan.
 */
export async function poursuivreEnArrierePlan(id: string) {
  const supabase = await supabaseServeur();
  const m = await modeles(supabase);
  const h = await headers();
  const origine = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const cookie = h.get("cookie") ?? "";
  after(async () => {
    try {
      const { reste } = await poursuivreLivrables(supabase, id, { modele: m.courant, appel: appelerPartie, budgetMs: BUDGET_MS, messageErreur: messageErreurIA });
      if (reste) await fetch(`${origine}/api/programmes/${id}/livrables/poursuivre`, { method: "POST", headers: { cookie } });
    } catch (e) {
      console.error("Rédaction des livrables :", e);
    }
  });
}

