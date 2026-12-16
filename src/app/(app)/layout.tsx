import { redirect } from "next/navigation";
import { exigerRole } from "@/lib/auth";
import { NAVIGATION, LIBELLES_ROLES } from "@/lib/roles";
import { BarreLaterale } from "@/components/barre-laterale";
import { deconnecter } from "@/app/connexion/actions";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const profil = await exigerRole();
  // Mot de passe provisoire donné par l'admin : à remplacer avant d'utiliser l'application
  if (profil.mdpProvisoire) redirect("/mot-de-passe");
  const entrees = NAVIGATION.filter((n) => n.roles.includes(profil.role));
  return (
    <div className="flex min-h-screen">
      <BarreLaterale entrees={entrees} nom={profil.nom} role={LIBELLES_ROLES[profil.role]} deconnecter={deconnecter} />
      <main className="flex-1 overflow-x-auto px-10 py-8"><div className="animate-apparition">{children}</div></main>
    </div>
  );
}
