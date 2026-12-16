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

export type GroupeNav = "Atelier" | "Production" | "Administration";
export type EntreeNav = { href: string; libelle: string; roles: readonly Role[]; groupe: GroupeNav; etape?: number };

/** Navigation principale : chaque module n'apparaît qu'aux rôles qui peuvent l'utiliser. */
export const NAVIGATION: EntreeNav[] = [
  { href: "/", libelle: "Tableau de bord", roles: ROLES, groupe: "Atelier" },
  { href: "/veille", libelle: "Veille", roles: ["admin", "concepteur", "lecteur"], groupe: "Atelier" },
  { href: "/idees", libelle: "Idées", roles: ["admin", "concepteur", "lecteur"], groupe: "Atelier" },
  { href: "/cartographie", libelle: "Cartographie", roles: ROLES, groupe: "Atelier" },
  { href: "/programmes", libelle: "Formations", roles: ROLES, groupe: "Production" },
  { href: "/newsletters", libelle: "Newsletter", roles: ROLES, groupe: "Production" },
  { href: "/import", libelle: "Import", roles: ["admin", "concepteur"], groupe: "Production" },
  { href: "/acces-claude", libelle: "Accès Claude (MCP)", roles: ["admin", "concepteur", "lecteur"], groupe: "Production" },
  { href: "/utilisateurs", libelle: "Utilisateurs", roles: ["admin"], groupe: "Administration" },
  { href: "/reglages", libelle: "Réglages", roles: ["admin"], groupe: "Administration" },
  { href: "/journal", libelle: "Journal", roles: ["admin"], groupe: "Administration" },
];

export const peutVoir = (href: string, role: Role) =>
  NAVIGATION.find((n) => n.href === href)?.roles.includes(role) ?? false;
