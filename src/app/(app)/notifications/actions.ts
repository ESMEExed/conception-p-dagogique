"use server";
import { revalidatePath } from "next/cache";
import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { marquerLues } from "@/lib/notifications";

export async function toutMarquerLu() {
  await exigerRole();
  await marquerLues(await supabaseServeur());
  revalidatePath("/notifications");
}

export async function supprimerLues() {
  await exigerRole();
  const supabase = await supabaseServeur();
  await supabase.from("notifications").delete().not("lue_le", "is", null);
  revalidatePath("/notifications");
}
