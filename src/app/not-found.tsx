import Link from "next/link";

/** Page introuvable (ou module masqué), en français. */
export default function Introuvable() {
  return (
    <main className="grid min-h-[60vh] place-items-center p-10 text-center">
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-framboise-fonce">Erreur 404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-nuit">Page introuvable</h1>
        <p className="mt-3 text-texte">Cette page n’existe pas, ou vous n’y avez pas accès.</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-bleu px-5 py-2.5 font-bold text-white hover:bg-nuit">Revenir au tableau de bord</Link>
      </div>
    </main>
  );
}
