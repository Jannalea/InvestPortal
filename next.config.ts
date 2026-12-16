import type { NextConfig } from "next";

// In GitHub Codespaces läuft die App hinter einer Portweiterleitung (https://<name>-3000.app.github.dev).
const codespaceOrigin = process.env.CODESPACE_NAME
  ? `${process.env.CODESPACE_NAME}-3000.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN ?? "app.github.dev"}`
  : undefined;

const nextConfig: NextConfig = {
  // Pakete mit nativen bzw. Node-spezifischen Abhängigkeiten nicht bündeln
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "nodemailer", "bcryptjs"],
  experimental: {
    serverActions: {
      // Uploads (Angebote, Fotos) bis 20 MB
      bodySizeLimit: "20mb",
      ...(codespaceOrigin ? { allowedOrigins: [codespaceOrigin] } : {}),
    },
  },
  poweredByHeader: false,
  // Original-Formular (AGH-Investitionsanforderung) wird zur Laufzeit gelesen
  outputFileTracingIncludes: { "/**": ["./src/lib/pdf/templates/*.pdf", "./public/brand/asklepios-logo.svg"] },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
