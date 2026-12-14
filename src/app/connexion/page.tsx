import Image from "next/image";
import { FormulaireConnexion } from "./formulaire";

export default async function PageConnexion({ searchParams }: PageProps<"/connexion">) {
  const { erreur } = await searchParams;
  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-bleu p-12 text-white md:flex">
        <div className="trame absolute inset-0 opacity-10" aria-hidden />
        <p className="relative text-sm font-bold tracking-[0.3em] text-rose">ESME EXECUTIVE EDUCATION</p>
        <div className="relative">
          <h1 className="text-5xl font-extrabold leading-tight">ESME Forge</h1>
          <p className="mt-4 max-w-md text-xl font-light">
            L’atelier de conception pédagogique : de la veille à la fiche catalogue.
          </p>
        </div>
        <p className="relative text-lg font-semibold">
          Nous transformons les compétences <span className="text-framboise">en performance.</span>
        </p>
      </section>
      <section className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <Image src="/logo-esme-exed.png" alt="ESME Executive Education" width={90} height={120} priority />
          <h2 className="mt-8 text-2xl font-extrabold text-bleu">Connexion</h2>
          <p className="mb-6 mt-2 text-texte">Recevez un lien de connexion par e-mail. Aucun mot de passe à retenir.</p>
          {erreur && (
            <p role="alert" className="mb-4 rounded-xl bg-rose/40 p-3 text-sm">
              Ce lien n’est plus valide. Demandez-en un nouveau.
            </p>
          )}
          <FormulaireConnexion />
          <p className="mt-8 text-xs text-texte">
            Accès sur invitation. Pour obtenir un compte, contactez l’équipe pédagogique.
          </p>
        </div>
      </section>
    </main>
  );
}
