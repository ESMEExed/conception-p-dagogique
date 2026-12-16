import { AttenteEsme } from "@/components/attente-esme";

// Affiché dès le clic sur une rubrique, pendant que le serveur prépare la page.
export default function Chargement() {
  return <AttenteEsme message="Chargement…" />;
}
