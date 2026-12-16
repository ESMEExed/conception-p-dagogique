import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { Carte, EnTete } from "@/components/ui";

const fmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Paris" });

export default async function PageJournal() {
  await exigerRole("admin");
  const supabase = await supabaseServeur();
  const [{ data: lignes }, { data: profils }] = await Promise.all([
    supabase.from("audit_log").select("id, profil_id, action, objet_type, objet_id, details, created_at")
      .order("created_at", { ascending: false }).limit(200),
    supabase.from("profils").select("id, nom"),
  ]);
  const noms = new Map(profils?.map((p) => [p.id, p.nom]));
  return (
    <>
      <EnTete titre="Journal des actions" sousTitre="Qui a fait quoi, et quand. Les 200 dernières actions." />
      <Carte className="p-0">
        <table className="w-full text-left text-sm">
          <thead className="entete-tableau"><tr><th className="px-5 py-3">Date</th><th>Utilisateur</th><th>Action</th><th>Objet</th><th className="pr-5">Détails</th></tr></thead>
          <tbody className="divide-y divide-gris">
            {lignes?.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap px-5 py-2">{fmt.format(new Date(l.created_at))}</td>
                <td>{l.profil_id ? noms.get(l.profil_id) ?? "—" : "Système"}</td>
                <td className="font-semibold">{l.action}</td>
                <td>{l.objet_type}</td>
                <td className="max-w-md truncate pr-5 font-mono text-xs text-texte">
                  {Object.keys(l.details ?? {}).length ? JSON.stringify(l.details) : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </>
  );
}
