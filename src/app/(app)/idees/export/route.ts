import { NextResponse, type NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { criteres, listerIdees } from "@/lib/idees/idees";
import { ideesVersXlsx } from "@/lib/idees/export";

/** Export Excel des idées (filtres de la liste repris), avec une ligne de moyennes. */
export async function GET(req: NextRequest) {
  const profil = await profilCourant();
  if (!profil || !["admin", "concepteur", "lecteur"].includes(profil.role)) {
    return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  }
  const p = req.nextUrl.searchParams;
  const supabase = await supabaseServeur();
  const [idees, crit] = await Promise.all([
    listerIdees(supabase, {
      statut: p.get("statut") ?? undefined,
      catalogue: p.get("catalogue") ?? undefined,
      enjeu: p.get("enjeu") ?? undefined,
      thematique: p.get("thematique") ?? undefined,
    }),
    criteres(supabase),
  ]);
  const octets = await ideesVersXlsx(idees, crit);
  await supabase.rpc("journaliser", { p_action: "export_idees", p_objet_type: "idee", p_objet_id: null, p_details: { lignes: idees.length } });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(Buffer.from(octets), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="ESME-Forge-idees-${date}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
