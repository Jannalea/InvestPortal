import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pakete mit nativen bzw. Node-spezifischen Abhängigkeiten nicht bündeln
  serverExternalPackages: ["pg", "@prisma/adapter-pg", "nodemailer", "bcryptjs"],
  experimental: {
    serverActions: {
      // Uploads (Angebote, Fotos) bis 20 MB
      bodySizeLimit: "20mb",
    },
  },
  poweredByHeader: false,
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
