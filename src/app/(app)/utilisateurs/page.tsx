import { exigerRole } from "@/lib/auth";
import { supabaseServeur } from "@/lib/supabase/server";
import { LIBELLES_ROLES, ROLES } from "@/lib/roles";
import { Carte, EnTete, Pastille } from "@/components/ui";
import { BoutonNouveauMotDePasse, FormulaireCompte } from "./formulaire-compte";
import { basculerActif, changerRole } from "./actions";

export default async function PageUtilisateurs() {
  const moi = await exigerRole("admin");
  const supabase = await supabaseServeur();
  const { data: profils } = await supabase.from("profils").select("id, email, nom, role, actif").order("nom");

  return (
    <>
      <EnTete titre="Utilisateurs" sousTitre="Créez les comptes de l’équipe pédagogique et des formateurs, et attribuez les rôles." />
      <Carte className="mb-6">
        <h2 className="mb-1 text-lg font-extrabold">Créer un compte</h2>
        <p className="mb-4 text-sm text-texte">Un mot de passe provisoire s’affiche : transmettez-le à la personne (de vive voix ou par message interne). Elle choisira le sien à sa première connexion.</p>
        <FormulaireCompte />
      </Carte>
      <Carte className="p-0">
        <table className="w-full text-left">
          <thead className="bg-rose/60 text-sm"><tr><th className="px-5 py-3">Nom</th><th>E-mail</th><th>Rôle</th><th className="px-4">Statut</th><th className="pr-5">Mot de passe</th></tr></thead>
          <tbody className="divide-y divide-gris">
            {profils?.map((p) => (
              <tr key={p.id} className={p.actif ? "" : "opacity-50"}>
                <td className="px-5 py-3 font-semibold">{p.nom}</td>
                <td>{p.email}</td>
                <td>
                  {p.id === moi.id ? <Pastille>{LIBELLES_ROLES[p.role as keyof typeof LIBELLES_ROLES]}</Pastille> : (
                    <form action={changerRole} className="flex gap-2">
                      <input type="hidden" name="id" value={p.id} />
                      <select name="role" defaultValue={p.role} aria-label={`Rôle de ${p.nom}`} className="rounded-lg border-2 border-gris px-2 py-1">
                        {ROLES.map((r) => <option key={r} value={r}>{LIBELLES_ROLES[r]}</option>)}
                      </select>
                      <button className="text-sm font-bold text-bleu">Enregistrer</button>
                    </form>
                  )}
                </td>
                <td className="px-4">
                  {p.id !== moi.id && (
                    <form action={basculerActif}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="text-sm font-bold text-bleu">{p.actif ? "Désactiver" : "Réactiver"}</button>
                    </form>
                  )}
                </td>
                <td className="py-3 pr-5">{p.id !== moi.id && p.actif && <BoutonNouveauMotDePasse id={p.id} nom={p.nom} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </>
  );
}
