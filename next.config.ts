import type { NextConfig } from "next";

// Outil interne entièrement authentifié : toutes les pages sont rendues à la requête.
// Cache Components n'apporte rien ici et complique la lecture de session ; on le laisse désactivé.
const nextConfig: NextConfig = {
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
