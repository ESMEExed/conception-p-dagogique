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

export type EntreeNav = { href: string; libelle: string; roles: readonly Role[]; etape?: number };

/** Navigation principale : chaque module n'apparaît qu'aux rôles qui peuvent l'utiliser. */
export const NAVIGATION: EntreeNav[] = [
  { href: "/", libelle: "Tableau de bord", roles: ROLES },
  { href: "/veille", libelle: "Veille", roles: ["admin", "concepteur", "lecteur"] },
  { href: "/idees", libelle: "Idées", roles: ["admin", "concepteur", "lecteur"] },
  { href: "/cartographie", libelle: "Cartographie", roles: ROLES },
  { href: "/programmes", libelle: "Formations", roles: ROLES },
  { href: "/newsletters", libelle: "Newsletter", roles: ROLES },
  { href: "/import", libelle: "Import", roles: ["admin", "concepteur"] },
  { href: "/acces-claude", libelle: "Accès Claude (MCP)", roles: ["admin", "concepteur", "lecteur"] },
  { href: "/utilisateurs", libelle: "Utilisateurs", roles: ["admin"] },
  { href: "/reglages", libelle: "Réglages", roles: ["admin"] },
  { href: "/journal", libelle: "Journal", roles: ["admin"] },
];

export const peutVoir = (href: string, role: Role) =>
  NAVIGATION.find((n) => n.href === href)?.roles.includes(role) ?? false;
