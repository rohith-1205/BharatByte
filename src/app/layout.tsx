/**
 * Root App Router layout for BharatByte.
 * Sets metadata and wraps the application in the cream (#FFF8EE) canvas.
 */
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BharatByte • Voice Helper for Everyday Apps",
  description:
    "Elder-friendly voice assistant prototype for changing a delivery address on a simulated Swiggy screen.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#FFF8EE] text-[#1A1F36] antialiased">
        {children}
      </body>
    </html>
  );
}
