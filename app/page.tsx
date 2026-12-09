/**
 * "/" — the BharatByte elder home: one big mic, the conversation and quick help
 * buttons. All behaviour lives in components/BharatByteApp.tsx.
 */
import type { Metadata } from "next";
import { BharatByteApp } from "@/components/BharatByteApp";

export const metadata: Metadata = {
  title: "BharatByte",
};

export default function HomePage() {
  return <BharatByteApp variant="home" />;
}
