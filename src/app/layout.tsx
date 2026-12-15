import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Asklepios-Hausschrift; next/font lädt sie beim Build und liefert sie selbst aus (keine Anfrage an Google im Betrieb).
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: { default: `${brand.appName} – ${brand.organisation}`, template: `%s · ${brand.appName}` },
  description: `${brand.appTagline} – ${brand.organisation}`,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#007377", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={inter.variable}>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
