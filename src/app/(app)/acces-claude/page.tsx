import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { LIBELLES_ROLES } from "@/lib/roles";
import { mesJetons, type Jeton } from "@/lib/mcp/jetons";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { NouveauJeton } from "./nouveau-jeton";
import { revoquer } from "./actions";

const OUTILS = [
  ["list_programmes", "Lister les programmes (filtres : statut, thématique, texte)", "lecture"],
  ["get_programme", "Lire une fiche complète, par identifiant ou référence (« IA 300 »)", "lecture"],
  ["create_programme_from_table", "Créer des brouillons depuis un tableau (aperçu, puis création)", "équipe"],
  ["add_idee", "Ajouter une idée, avec règles d’exclusion et note /100", "équipe"],
  ["search_veille", "Chercher dans la veille, chaque fait avec son URL", "lecture"],
] as const;

const date = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

export default async function PageAccesClaude() {
  const profil = await exigerRole("admin", "concepteur", "lecteur");
  const supabase = await supabaseServeur();
  const urlMcp = `${SITE_URL.replace(/\/$/, "")}/api/mcp`;
  const jetons = await mesJetons(supabase, profil.id);
  const tous =
    profil.role === "admin"
      ? ((await supabase
          .from("api_tokens")
          .select("id, libelle, prefixe, dernier_usage, revoque, created_at, expire_le, profils (nom, email)")
          .neq("profil_id", profil.id)
          .eq("revoque", false)
          .order("created_at", { ascending: false })).data ?? [])
      : [];

  return (
    <>
      <EnTete
        titre="Accès Claude (MCP)"
        sousTitre="Branchez Claude sur ESME Forge : il peut lire les programmes et la veille, créer des brouillons et ajouter des idées, avec exactement vos droits."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Carte>
            <h2 className="mb-3 text-xl font-extrabold text-bleu">Créer un jeton personnel</h2>
            <p className="mb-4 text-texte">
              Le jeton agit avec votre compte ({LIBELLES_ROLES[profil.role]}) : les règles d’accès de l’application s’appliquent à chaque appel, et chaque action est inscrite au journal.
            </p>
            <NouveauJeton urlMcp={urlMcp} />
          </Carte>

          <Carte className="overflow-x-auto p-0">
            <h2 className="px-5 pt-5 text-xl font-extrabold text-bleu">Mes jetons</h2>
            {jetons.length ? <TableJetons jetons={jetons} /> : <p className="p-5 text-texte">Aucun jeton pour l’instant.</p>}
          </Carte>

          {profil.role === "admin" && (
            <Carte className="overflow-x-auto p-0">
              <h2 className="px-5 pt-5 text-xl font-extrabold text-bleu">Jetons actifs des autres comptes</h2>
              {tous.length ? (
                <TableJetons jetons={tous as unknown as (Jeton & { profils: { nom: string; email: string } })[]} avecProprietaire />
              ) : (
                <p className="p-5 text-texte">Aucun autre jeton actif.</p>
              )}
            </Carte>
          )}
        </div>

        <aside className="space-y-6">
          <Carte>
            <h2 className="mb-2 font-extrabold text-bleu">Adresse du serveur</h2>
            <code data-testid="url-mcp" className="block break-all rounded-lg bg-creme p-3 text-sm">{urlMcp}</code>
            <p className="mt-3 text-sm text-texte">Transport HTTP (Streamable HTTP), en-tête <code>Authorization: Bearer &lt;jeton&gt;</code>.</p>
            <h3 className="mt-4 font-bold">Claude Code</h3>
            <p className="text-sm text-texte">La commande à copier est affichée à la création du jeton.</p>
            <h3 className="mt-4 font-bold">Claude.ai (connecteur partagé)</h3>
            <p className="text-sm text-texte">Les connecteurs de claude.ai demandent une connexion OAuth, prévue dans une version ultérieure : en attendant, utilisez Claude Code ou un client MCP qui accepte un en-tête d’autorisation.</p>
          </Carte>
          <Carte>
            <h2 className="mb-2 font-extrabold text-bleu">Outils disponibles</h2>
            <ul className="space-y-3 text-sm">
              {OUTILS.map(([nom, desc, acces]) => (
                <li key={nom}>
                  <code className="font-bold text-nuit">{nom}</code> <Pastille ton={acces === "équipe" ? "prune" : "gris"}>{acces === "équipe" ? "admin, concepteur" : "tous"}</Pastille>
                  <p className="text-texte">{desc}</p>
                </li>
              ))}
            </ul>
          </Carte>
        </aside>
      </div>
    </>
  );
}

/** Requête rendue à la demande (page dynamique) : la date du serveur fait foi. */
const estExpire = (expireLe: string | null) => Boolean(expireLe && Date.parse(expireLe) < Date.now());

function TableJetons({ jetons, avecProprietaire = false }: { jetons: (Jeton & { profils?: { nom: string; email: string } })[]; avecProprietaire?: boolean }) {
  return (
    <table className="mt-3 w-full text-left text-sm">
      <thead className="entete-tableau">
        <tr>
          <th className="px-5 py-2">Nom</th>
          {avecProprietaire && <th className="px-5 py-2">Compte</th>}
          <th className="whitespace-nowrap px-5 py-2">Dernier usage</th><th className="whitespace-nowrap px-5 py-2">Expire le</th>
          <th className="px-5 py-2">État</th><th className="px-5 py-2"><span className="sr-only">Action</span></th>
        </tr>
      </thead>
      <tbody>
        {jetons.map((j) => {
          const expire = estExpire(j.expire_le);
          return (
            <tr key={j.id} className="border-t border-gris">
              <td className="px-5 py-2"><span className="font-semibold">{j.libelle}</span><br /><code className="text-xs text-texte">{j.prefixe}… · créé le {date(j.created_at)}</code></td>
              {avecProprietaire && <td className="px-5 py-2">{j.profils?.nom || j.profils?.email}</td>}
                                          <td className="whitespace-nowrap px-5 py-2">{j.dernier_usage ? date(j.dernier_usage) : "Jamais"}</td>
              <td className="whitespace-nowrap px-5 py-2">{j.expire_le ? date(j.expire_le) : "—"}</td>
              <td className="px-5 py-2">
                {j.revoque ? <Pastille ton="framboise">Révoqué</Pastille>
                  : expire ? <Pastille ton="gris">Expiré</Pastille>
                  : <Pastille ton="bleu">Actif</Pastille>}
              </td>
              <td className="px-5 py-2 text-right">
                {!j.revoque && (
                  <form action={revoquer.bind(null, j.id)}>
                    <button aria-label={`Révoquer le jeton ${j.libelle}`} className="font-semibold text-framboise-fonce underline">Révoquer</button>
                  </form>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
