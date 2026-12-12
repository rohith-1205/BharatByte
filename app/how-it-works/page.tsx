/**
 * /how-it-works — Architecture pipeline diagram, live status panel, fallback matrix,
 * data privacy boundary table, and measured quality metrics loaded from public/build-stats.json.
 */
import type { Metadata } from "next";
import { HowItWorksContent } from "@/components/HowItWorksContent";
import { readBuildStats } from "@/lib/buildStatsServer";

export const metadata: Metadata = {
  title: "How BharatByte works",
};

export default function HowItWorksPage() {
  const stats = readBuildStats();
  return <HowItWorksContent initialStats={stats} />;
}
