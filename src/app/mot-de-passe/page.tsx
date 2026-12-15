import Image from "next/image";
import Link from "next/link";
import { exigerRole } from "@/lib/auth";
import { LONGUEUR_MIN_MDP } from "@/lib/mot-de-passe";
import { FormulaireMotDePasse } from "./formulaire";

export default async function PageMotDePasse() {
  const profil = await exigerRole();
  return (
    <main className="flex min-h-screen items-center justify-center bg-creme p-8">
      <div className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-sm">
        <Image src="/logo-esme-exed.png" alt="ESME Executive Education" width={60} height={80} />
        <h1 className="mt-6 text-2xl font-extrabold text-bleu">
          {profil.mdpProvisoire ? "Choisissez votre mot de passe" : "Changer de mot de passe"}
        </h1>
        <p className="mb-6 mt-2 text-texte">
          {profil.mdpProvisoire
            ? `Bienvenue ${profil.nom}. Le mot de passe provisoire qui vous a été remis ne sert qu’une fois : remplacez-le par le vôtre.`
            : "Saisissez votre nouveau mot de passe."}
        </p>
        <FormulaireMotDePasse longueurMin={LONGUEUR_MIN_MDP} />
        {!profil.mdpProvisoire && <Link href="/" className="mt-4 inline-block text-sm font-semibold text-bleu">Annuler</Link>}
      </div>
    </main>
  );
}
