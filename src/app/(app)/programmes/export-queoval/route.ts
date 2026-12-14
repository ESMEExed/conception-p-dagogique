import { NextResponse, type NextRequest } from "next/server";
import { profilCourant } from "@/lib/auth";
import { estEquipe } from "@/lib/roles";
import { supabaseServeur } from "@/lib/supabase/server";
import { heuresDe } from "@/lib/fiche/regles";
import { chargerFiche } from "@/lib/programmes";
import { PERIMETRES_QUEOVAL, queovalVersXlsx, type ProgrammeQueoval } from "@/lib/pipeline/exports";

/** Export du catalogue au format de reprise de données Queoval (onglets catégories et produits). */
export async function GET(req: NextRequest) {
  const profil = await profilCourant();
  if (!profil || !estEquipe(profil.role)) return NextResponse.json({ erreur: "Accès refusé." }, { status: 403 });
  const cle = req.nextUrl.searchParams.get("perimetre") === "valide" ? "valide" : "publie";
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from("programmes").select("id").in("statut", [...PERIMETRES_QUEOVAL[cle]]);
  if (error) return NextResponse.json({ erreur: error.message }, { status: 500 });

  const fiches = await Promise.all((data ?? []).map((p) => chargerFiche(supabase, p.id)));
  const programmes: ProgrammeQueoval[] = fiches.flatMap((f) =>
    f?.fiche
      ? [{ ref: f.ref, thematique: f.thematique, libelleThematique: f.sousThematique, dureeHeures: heuresDe(f.fiche.duree_jours), fiche: f.fiche }]
      : [],
  );
  const { octets, nb, ignores } = await queovalVersXlsx(programmes);
  await supabase.rpc("journaliser", {
    p_action: "export_queoval",
    p_objet_type: "programme",
    p_objet_id: null,
    p_details: { perimetre: cle, produits: nb, ignores: ignores.length },
  });
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(Buffer.from(octets), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="ESME-Forge-Queoval-${cle}-${date}.xlsx"`,
      "Cache-Control": "no-store",
      "X-Produits-Ignores": String(ignores.length),
    },
  });
}
