/**
 * Root App Router layout for BharatByte.
 * Sets page metadata and loads global Tailwind styles.
 */
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BharatByte",
  description:
    "Fewer 'How do I do this?' calls. More 'How are you?' calls.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream antialiased">{children}</body>
    </html>
  );
}
