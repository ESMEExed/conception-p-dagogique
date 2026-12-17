export const ROLES = ["admin", "concepteur", "formateur", "lecteur"] as const;
export type Role = (typeof ROLES)[number];

export const LIBELLES_ROLES: Record<Role, string> = {
  admin: "Administratrice / administrateur",
  concepteur: "Concepteur·rice",
  formateur: "Formateur·rice",
  lecteur: "Lecteur·rice",
};

export const ROLES_EQUIPE = ["admin", "concepteur"] as const satisfies readonly Role[];
export const estEquipe = (r: Role) => r === "admin" || r === "concepteur";

export type GroupeNav = "Pilotage" | "Conception" | "Diffusion et outils" | "Administration";
export type EntreeNav = { href: string; libelle: string; roles: readonly Role[]; groupe: GroupeNav; etape?: number };

/**
 * Navigation principale, dans l'ordre du travail : on pilote, on observe (veille), on imagine
 * (idées), on conçoit (formations), puis on diffuse. Chaque module n'apparaît qu'aux rôles
 * qui peuvent l'utiliser.
 */
export const NAVIGATION: EntreeNav[] = [
  { href: "/", libelle: "Tableau de bord", roles: ROLES, groupe: "Pilotage" },
  { href: "/cartographie", libelle: "Cartographie", roles: ROLES, groupe: "Pilotage" },
  { href: "/veille", libelle: "Veille", roles: ["admin", "concepteur", "lecteur"], groupe: "Conception" },
  { href: "/idees", libelle: "Idées", roles: ["admin", "concepteur", "lecteur"], groupe: "Conception" },
  { href: "/programmes", libelle: "Formations", roles: ROLES, groupe: "Conception" },
  // Module e-learning : affiché selon le réglage « elearning.visibilite » (masqué par défaut)
  { href: "/elearning", libelle: "E-learning", roles: ROLES, groupe: "Conception" },
  { href: "/newsletters", libelle: "Newsletter", roles: ROLES, groupe: "Diffusion et outils" },
  { href: "/import", libelle: "Import", roles: ["admin", "concepteur"], groupe: "Diffusion et outils" },
  { href: "/acces-claude", libelle: "Accès Claude (MCP)", roles: ["admin", "concepteur", "lecteur"], groupe: "Diffusion et outils" },
  { href: "/utilisateurs", libelle: "Utilisateurs", roles: ["admin"], groupe: "Administration" },
  { href: "/reglages", libelle: "Réglages", roles: ["admin"], groupe: "Administration" },
  { href: "/journal", libelle: "Journal", roles: ["admin"], groupe: "Administration" },
];

export const peutVoir = (href: string, role: Role) =>
  NAVIGATION.find((n) => n.href === href)?.roles.includes(role) ?? false;
