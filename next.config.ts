import type { NextConfig } from "next";

// Outil interne entièrement authentifié : toutes les pages sont rendues à la requête.
// Cache Components n'apporte rien ici et complique la lecture de session ; on le laisse désactivé.
const nextConfig: NextConfig = {
  // La signature pédagogique est lue au moment de la génération : on l'embarque dans les fonctions.
  // Import de fichiers (étape 4) : 4 Mo maximum, la limite des fonctions Vercel étant 4,5 Mo.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Navigation instantanée : les rubriques du menu sont préchargées en entier (prefetch),
    // et une page déjà vue reste réutilisable 30 s (60 s si préchargée). Toute modification
    // faite dans l'application vide ce cache (revalidatePath dans les actions).
    staleTimes: { dynamic: 30, static: 60 },
  },
  outputFileTracingIncludes: {
    "/**": ["./sources/signature-pedagogique.md"],
    // Assistant : base de connaissances (guide de la plateforme, process ESME), lue à l'exécution
    "/api/assistant": ["./sources/connaissances/**"],
    // Export PDF sur Vercel : Chromium allégé (lu à l'exécution, invisible pour le traçage)
    // et playwright-core, dont browsers.json est lu à l'exécution (absent sinon : export en échec).
    "/api/programmes/\\[id\\]/pdf": [
      "./node_modules/@sparticuz/chromium/bin/**",
      "./node_modules/playwright-core/browsers.json",
      "./node_modules/playwright-core/package.json",
      "./node_modules/playwright-core/lib/**",
    ],
    // Export Word : logo et icônes du modèle « Fiche Prog », lus à l'exécution
    "/api/programmes/\\[id\\]/docx": ["./public/fiche-prog/png/**"],
    // Export PowerPoint : modèle « Fiche Prog » (masques, icônes, bandeaux des domaines), lu à l'exécution
    "/api/programmes/\\[id\\]/pptx": ["./sources/modele-fiche-prog.pptx"],
    // Export SCORM : fichiers du lecteur e-learning (lecteur, liaison SCORM, style, police, logo)
    "/api/elearning/\\[id\\]/scorm": ["./public/elearning-lecteur/**"],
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
