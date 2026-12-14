import type { NextConfig } from "next";

// Outil interne entièrement authentifié : toutes les pages sont rendues à la requête.
// Cache Components n'apporte rien ici et complique la lecture de session ; on le laisse désactivé.
const nextConfig: NextConfig = {
  // La signature pédagogique est lue au moment de la génération : on l'embarque dans les fonctions.
  outputFileTracingIncludes: {
    "/**": ["./sources/signature-pedagogique.md"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
