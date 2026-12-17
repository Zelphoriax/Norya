import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Site statique (dossier out/) : publié tel quel sur Cloudflare, sans serveur.
  output: "export",
  trailingSlash: true,
  turbopack: { root: __dirname },
  // Le badge de développement de Next passe à droite : l'accroche occupe le bas gauche.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
