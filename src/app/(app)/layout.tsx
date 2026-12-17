import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { NAVIGATION, LIBELLES_ROLES, estEquipe } from "@/lib/roles";
import { BarreLaterale } from "@/components/barre-laterale";
import { BarreHaut } from "@/components/barre-haut";
import { EffetsInterface } from "@/components/effets-interface";
import { Assistant } from "@/components/assistant";
import { deconnecter } from "@/app/connexion/actions";
import { supabaseServeur } from "@/lib/supabase/server";
import { reglagesElearning } from "@/lib/elearning/donnees";
import { moduleVisible } from "@/lib/elearning/regles";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const profil = await exigerRole();
  // Mot de passe provisoire donné par l'admin : à remplacer avant d'utiliser l'application
  if (profil.mdpProvisoire) redirect("/mot-de-passe");
  const elearning = moduleVisible(await reglagesElearning(await supabaseServeur()), profil.role);
  const entrees = NAVIGATION.filter((n) => n.roles.includes(profil.role) && (n.href !== "/elearning" || elearning));
  return (
    <div className="fond-app flex min-h-screen">
      <BarreLaterale entrees={entrees} nom={profil.nom} role={LIBELLES_ROLES[profil.role]} deconnecter={deconnecter} />
      <EffetsInterface />
      <div className="relative min-w-0 flex-1">
        <BarreHaut pages={entrees.map(({ href, libelle }) => ({ href, libelle }))} equipe={estEquipe(profil.role)} iaPrete={Boolean(process.env.ANTHROPIC_API_KEY)} />
        <main className="overflow-x-auto px-10 pb-12 pt-8"><div className="animate-apparition">{children}</div></main>
      </div>
      <Assistant iaPrete={Boolean(process.env.ANTHROPIC_API_KEY)} />
    </div>
  );
}
