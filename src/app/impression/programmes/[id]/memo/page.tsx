import { notFound, redirect } from "next/navigation";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { chargerFiche } from "@/lib/programmes";
import { chargerLivrables } from "@/lib/livrables/livrables";
import type { Memo } from "@/lib/livrables/schemas";
import { MemoEsme } from "@/components/documents/memo-esme";

/** Fiche mémo seule, au graphisme ESME : aperçu et export PDF. */
export default async function PageImpressionMemo({ params }: PageProps<"/impression/programmes/[id]/memo">) {
  if (!(await profilCourant())) redirect("/connexion");
  const { id } = await params;
  const supabase = await supabaseServeur();
  const [p, livrables] = await Promise.all([chargerFiche(supabase, id), chargerLivrables(supabase, id).catch(() => ({}) as Awaited<ReturnType<typeof chargerLivrables>>)]);
  const memo = livrables.memo;
  if (!p?.fiche || memo?.statut !== "pret" || !memo.parties[0]) notFound();
  return (
    <main className="bg-white print:bg-white">
      <MemoEsme memo={memo.parties[0] as Memo} titre={p.fiche.titre} reference={p.ref} mentions={p.mentions} />
    </main>
  );
}
