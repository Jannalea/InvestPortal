import type { Metadata, Viewport } from "next";
import "./globals.css";
import { brand } from "@/config/brand";

export const metadata: Metadata = {
  title: { default: `${brand.appName} – ${brand.organisation}`, template: `%s · ${brand.appName}` },
  description: `${brand.appTagline} – ${brand.organisation}`,
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#123668", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
