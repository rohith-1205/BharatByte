/**
 * Prominent "Ask BharatByte" microphone card placed directly under the hero
 * and outside the simulated phone so users have one generic voice entry point.
 */
"use client";

import { Mic } from "lucide-react";
import type { Lang } from "@/lib/types";

interface AskBharatByteCardProps {
  lang: Lang;
  promptText: string;
  englishSubtitle?: string | null;
  onOpenVoice: () => void;
}

export function AskBharatByteCard({
  lang,
  promptText,
  englishSubtitle = null,
  onOpenVoice,
}: AskBharatByteCardProps) {
  const showSubtitle =
    Boolean(englishSubtitle) && lang !== "en" && englishSubtitle !== promptText;

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-5 sm:px-6">
      <section
        aria-label="Ask BharatByte"
        className="bb-card flex flex-col items-start justify-between gap-4 border-2 border-indigo/20 bg-white p-5 sm:flex-row sm:items-center sm:p-6"
      >
        <div className="space-y-1">
          <h2 className="type-section text-indigo">Ask BharatByte</h2>
          <p className="type-body font-semibold text-[#1A1F36]">
            {promptText}
          </p>
          {showSubtitle && (
            <p className="type-meta font-medium text-[#475569]">
              {englishSubtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenVoice}
          aria-label="Ask BharatByte"
          className="inline-flex min-h-[64px] w-full shrink-0 items-center justify-center gap-3 rounded-2xl bg-saffron px-7 py-3 text-[calc(20px*var(--text-scale))] font-extrabold text-[#1A1F36] shadow-md transition hover:brightness-95 sm:w-auto"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo text-white">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>Ask BharatByte</span>
        </button>
      </section>
    </div>
  );
}
