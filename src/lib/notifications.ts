import type { SupabaseClient } from "@supabase/supabase-js";

/** Notification du centre de notifications (créée par la base, voir la migration). */
export type Notification = {
  id: string;
  type: "pret" | "echec" | "info";
  titre: string;
  message: string;
  lien: string | null;
  lue_le: string | null;
  created_at: string;
};

export const LIMITE_PANNEAU = 30;

export async function chargerNotifications(supabase: SupabaseClient, limite = LIMITE_PANNEAU, nonLuesSeulement = false) {
  let requete = supabase
    .from("notifications")
    .select("id, type, titre, message, lien, lue_le, created_at")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (nonLuesSeulement) requete = requete.is("lue_le", null);
  const [{ data }, { count }] = await Promise.all([
    requete,
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("lue_le", null),
  ]);
  return { notifications: (data ?? []) as Notification[], nonLues: count ?? 0 };
}

/** Marque comme lues les notifications données, ou toutes si `ids` est absent. */
export async function marquerLues(supabase: SupabaseClient, ids?: string[]) {
  let requete = supabase.from("notifications").update({ lue_le: new Date().toISOString() }).is("lue_le", null);
  if (ids) requete = requete.in("id", ids);
  const { error } = await requete;
  return !error;
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j », puis la date. */
export function ilYA(date: string, maintenant = Date.now()): string {
  const s = Math.max(0, (maintenant - new Date(date).getTime()) / 1000);
  if (s < 60) return "à l’instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 172800) return "hier";
  if (s < 7 * 86400) return `il y a ${Math.floor(s / 86400)} j`;
  return new Date(date).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** Notifications arrivées depuis le dernier passage (non lues, absentes de la liste connue). */
export function nouvelles(connues: ReadonlySet<string>, liste: Notification[]): Notification[] {
  return liste.filter((n) => !n.lue_le && !connues.has(n.id));
}

/** Titre de l'onglet avec le nombre de non lues : « (3) ESME Forge ». */
export function titreOnglet(titre: string, nonLues: number): string {
  const base = titre.replace(/^\(\d+\+?\)\s*/, "");
  return nonLues > 0 ? `(${nonLues > 99 ? "99+" : nonLues}) ${base}` : base;
}
