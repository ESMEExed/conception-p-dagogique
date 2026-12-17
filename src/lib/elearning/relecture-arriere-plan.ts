import "server-only";
import { after } from "next/server";
import { supabaseServeur } from "@/lib/supabase/server";
import { messageErreurIA } from "@/lib/ia/client";
import { modeles } from "@/lib/programmes";
import { ErreurElearning } from "./donnees";
import { relireModule } from "./ia";
import { executerRelecture } from "./redaction-relecture";

/** Lance la relecture après la réponse (modèle de conception), dans la même fonction (300 s). */
export async function relectureEnArrierePlan(id: string, lancement: string, nom: string) {
  const supabase = await supabaseServeur();
  const m = await modeles(supabase);
  after(async () => {
    await executerRelecture(supabase, id, lancement, {
      modele: m.conception, nom, appel: relireModule,
      messageErreur: (e) => (e instanceof ErreurElearning ? e.message : messageErreurIA(e)),
    });
  });
}
