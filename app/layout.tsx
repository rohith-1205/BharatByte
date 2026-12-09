/**
 * Root App Router layout for BharatByte.
 * Self-hosts Plus Jakarta Sans, Noto Sans Tamil, and Noto Sans Devanagari via @fontsource
 * so builds work cleanly offline / inside Docker with zero Google Fonts network dependency,
 * sets SEO & Open Graph metadata with metadataBase, and enforces the cream background.
 * Also renders the calm OfflineBanner on every page while the browser is offline.
 */
import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/noto-sans-tamil/400.css";
import "@fontsource/noto-sans-tamil/600.css";
import "@fontsource/noto-sans-tamil/700.css";
import "@fontsource/noto-sans-tamil/800.css";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "@fontsource/noto-sans-devanagari/800.css";
import "./globals.css";
import { OfflineBanner } from "@/components/OfflineBanner";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";

export const viewport: Viewport = {
  themeColor: "#2B3A8F",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "BharatByte: voice help for India's elders",
  description:
    "When an app confuses your parents, BharatByte talks them through it in Tamil, Hindi, or English—with built-in scam protection and one-tap family help.",
  applicationName: "BharatByte",
  appleWebApp: {
    capable: true,
    title: "BharatByte",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
  openGraph: {
    title: "BharatByte: voice help for India's elders",
    description:
      "Voice-first step-by-step guidance for elderly Indians across Swiggy, WhatsApp, and Uber in Tamil, Hindi, and English.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BharatByte: voice help for India's elders",
    description:
      "Voice-first step-by-step guidance for elderly Indians in Tamil, Hindi, and English.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream antialiased">
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
