/**
 * Root App Router layout for BharatByte.
 * Loads Plus Jakarta Sans, Noto Sans Tamil, and Noto Sans Devanagari via next/font,
 * sets SEO & Open Graph metadata, and enforces the cream background.
 */
import type { Metadata } from "next";
import {
  Noto_Sans_Devanagari,
  Noto_Sans_Tamil,
  Plus_Jakarta_Sans,
} from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-latin",
  display: "swap",
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-tamil",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-devanagari",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BharatByte: voice help for India's elders",
  description:
    "When an app confuses your parents, BharatByte talks them through it in Tamil, Hindi, or English—with built-in scam protection and one-tap family help.",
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
    <html
      lang="en"
      className={`${plusJakarta.variable} ${notoTamil.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-screen bg-cream antialiased">{children}</body>
    </html>
  );
}
