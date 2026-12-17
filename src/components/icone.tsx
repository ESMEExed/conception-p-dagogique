/** Pictogrammes au trait de l'interface (24 × 24, couleur du texte). */
const TRACES = {
  accueil: "M3 11l9-7 9 7 M5 10v10h5v-6h4v6h5V10",
  veille: "M4 11a8 8 0 0 1 8 8 M4 5a14 14 0 0 1 14 14 M5 19h.01",
  idees: "M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
  cartographie: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z M9 4v14 M15 6v14",
  formations: "M3 7l9-4 9 4-9 4-9-4z M7 9v5c0 1.7 2.2 3 5 3s5-1.3 5-3V9 M21 7v6",
  newsletter: "M3 5h18v14H3z M3 6l9 7 9-7",
  import: "M12 3v12 M7 10l5 5 5-5 M4 19h16",
  claude: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  utilisateurs: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-3.9 3.1-7 7-7s7 3.1 7 7 M17 3.5a4 4 0 0 1 0 7.5 M22 21c0-3-1.8-5.6-4.5-6.6",
  reglages: "M4 6h10 M18 6h2 M16 4v4 M4 12h4 M12 12h8 M10 10v4 M4 18h12 M20 18h0 M18 16v4",
  journal: "M6 3h10l4 4v14H6z M10 9h6 M10 13h6 M10 17h4",
  recherche: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-5-5",
  plus: "M12 5v14 M5 12h14",
  etincelle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  fleche: "M5 12h14 M13 6l6 6-6 6",
  cle: "M15 7a4 4 0 1 1-3.5 6L4 20.5V17h3v-3h3l1.5-1.5",
  sortie: "M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10",
  document: "M6 3h9l4 4v14H6z M14 3v5h5",
  replier: "M15 6l-6 6 6 6",
  cloche: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0",
  coche: "M5 12l5 5 9-10",
  alerte: "M12 3l10 18H2z M12 10v4 M12 17.5h.01",
  elearning: "M3 5h18v11H3z M8 20h8 M12 16v4 M10 8.5v5l4-2.5z",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v6 M12 7.5h.01",
} as const;

export type NomIcone = keyof typeof TRACES;

/** Pictogramme associé à chaque entrée de la navigation principale. */
export const ICONES_NAV: Record<string, NomIcone> = {
  "/": "accueil",
  "/veille": "veille",
  "/idees": "idees",
  "/cartographie": "cartographie",
  "/programmes": "formations",
  "/elearning": "elearning",
  "/newsletters": "newsletter",
  "/import": "import",
  "/acces-claude": "claude",
  "/utilisateurs": "utilisateurs",
  "/reglages": "reglages",
  "/journal": "journal",
};

export function Icone({ nom, className = "h-5 w-5" }: { nom: NomIcone; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 fill-none stroke-current stroke-[1.8] [stroke-linecap:round] [stroke-linejoin:round] ${className}`}>
      <path d={TRACES[nom]} />
    </svg>
  );
}
