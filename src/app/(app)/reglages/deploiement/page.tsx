import { headers } from "next/headers";
import { exigerRole } from "@/lib/auth";
import { supabaseService } from "@/lib/supabase/server";
import { Carte, EnTete } from "@/components/ui";
import { controlesDeploiement, TABLES_ATTENDUES, type Niveau, type Sondes } from "@/lib/deploiement";

const STYLE: Record<Niveau, { pastille: string; libelle: string }> = {
  ok: { pastille: "bg-bleu text-white", libelle: "OK" },
  alerte: { pastille: "bg-framboise text-nuit", libelle: "À compléter" },
  erreur: { pastille: "bg-red-700 text-white", libelle: "Bloquant" },
};

async function sonder(origine: string): Promise<Sondes> {
  try {
    const service = supabaseService();
    const tables = await Promise.all(
      TABLES_ATTENDUES.map(async (t) => ({ t, ok: !(await service.from(t).select("*", { count: "exact", head: true })).error })),
    );
    if (tables.every((x) => !x.ok)) return { origine, tablesManquantes: null, nbAdmins: null, nbComptesDemo: null };
    const [admins, demo] = await Promise.all([
      service.from("profils").select("*", { count: "exact", head: true }).eq("role", "admin").eq("actif", true),
      service.from("profils").select("*", { count: "exact", head: true }).like("email", "%@esme-forge.test").eq("actif", true),
    ]);
    return { origine, tablesManquantes: tables.filter((x) => !x.ok).map((x) => x.t), nbAdmins: admins.count ?? null, nbComptesDemo: demo.count ?? null };
  } catch {
    return { origine, tablesManquantes: null, nbAdmins: null, nbComptesDemo: null };
  }
}

export default async function PageDeploiement() {
  await exigerRole("admin");
  const h = await headers();
  const hote = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)/.test(hote) ? "http" : "https");
  const controles = controlesDeploiement(process.env, await sonder(`${proto}://${hote}`));
  const bloquants = controles.filter((c) => c.niveau === "erreur").length;
  const alertes = controles.filter((c) => c.niveau === "alerte").length;
  return (
    <>
      <EnTete titre="État du déploiement" sousTitre="Vérification de la configuration du serveur. Aucune valeur secrète n’est affichée." />
      <Carte className="mb-6">
        <p data-testid="bilan-deploiement" className="text-lg font-extrabold">
          {bloquants ? `${bloquants} point(s) bloquant(s)` : alertes ? `Prêt, ${alertes} point(s) à compléter` : "Tout est prêt."}
        </p>
      </Carte>
      <Carte>
        <ul className="divide-y divide-gris/40">
          {controles.map((c) => (
            <li key={c.code} data-controle={c.code} data-niveau={c.niveau} className="grid gap-2 py-3 md:grid-cols-[14rem_8rem_1fr] md:items-center">
              <span className="font-bold">{c.libelle}</span>
              <span className={`w-fit rounded-full px-3 py-0.5 text-xs font-bold ${STYLE[c.niveau].pastille}`}>{STYLE[c.niveau].libelle}</span>
              <span className="text-sm text-texte">{c.detail}</span>
            </li>
          ))}
        </ul>
      </Carte>
    </>
  );
}
