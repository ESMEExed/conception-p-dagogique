/** Référentiels de l'idéation, tirés de la signature pédagogique (§ 5). */

export const ENJEUX = [
  "Transition énergétique",
  "IA et transformation numérique",
  "Cybersécurité et résilience",
  "Performance industrielle",
  "Management et leadership de la transformation",
  "Gestion de projet et ingénierie",
] as const;
export type Enjeu = (typeof ENJEUX)[number];

export const SECTEURS = ["Énergie et environnement", "Industrie", "Numérique et technologies"] as const;

export const DISPOSITIFS = [
  ["inter", "Inter-entreprises"],
  ["intra", "Intra-entreprise"],
  ["poei", "POEI"],
  ["reconversion_vae", "Reconversion / VAE"],
] as const;
export type Dispositif = (typeof DISPOSITIFS)[number][0];
export const LIBELLE_DISPOSITIF = Object.fromEntries(DISPOSITIFS) as Record<Dispositif, string>;

export const STATUTS_IDEE = {
  proposee: "Proposée",
  retenue: "Retenue",
  rejetee: "Rejetée",
  developpee: "Développée en programme",
} as const;
export type StatutIdee = keyof typeof STATUTS_IDEE;

export const TONS_STATUT: Record<StatutIdee, "bleu" | "framboise" | "gris" | "prune"> = {
  proposee: "gris",
  retenue: "bleu",
  rejetee: "framboise",
  developpee: "prune",
};
