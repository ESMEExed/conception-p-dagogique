// Affiché dès le clic sur une rubrique, pendant que le serveur prépare la page.
export default function Chargement() {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-3 py-16 text-texte">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-gris border-t-bleu" aria-hidden="true" />
      <span>Chargement…</span>
    </div>
  );
}
