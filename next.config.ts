import type { NextConfig } from "next";

// Outil interne entièrement authentifié : toutes les pages sont rendues à la requête.
// Cache Components n'apporte rien ici et complique la lecture de session ; on le laisse désactivé.
const nextConfig: NextConfig = {
  // La signature pédagogique est lue au moment de la génération : on l'embarque dans les fonctions.
  // Import de fichiers (étape 4) : 4 Mo maximum, la limite des fonctions Vercel étant 4,5 Mo.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
  outputFileTracingIncludes: {
    "/**": ["./sources/signature-pedagogique.md"],
    // Export PDF sur Vercel : Chromium allégé (lu à l'exécution, invisible pour le traçage)
    "/api/programmes/\\[id\\]/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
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
