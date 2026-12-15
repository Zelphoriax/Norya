import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: { root: __dirname },
  // Le badge de développement de Next passe à droite : l'accroche occupe le bas gauche.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
