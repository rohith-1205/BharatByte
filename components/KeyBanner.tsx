/**
 * Small dismissible banner displayed when no Sarvam API key is configured.
 */
"use client";

import { Info, X } from "lucide-react";

interface KeyBannerProps {
  visible: boolean;
  onDismiss: () => void;
}

export function KeyBanner({ visible, onDismiss }: KeyBannerProps) {
  if (!visible) return null;

  return (
    <div
      role="status"
      className="mx-auto mb-3 flex max-w-[1200px] flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E5DAC5] bg-white px-4 py-3 text-[#1A1F36] shadow-[0_2px_12px_rgba(43,58,143,0.05)]"
    >
      <div className="type-body flex items-center gap-2 font-semibold">
        <Info className="h-6 w-6 shrink-0 text-[#0A6E62]" aria-hidden="true" />
        <span>Running in free browser-voice mode. Demo mode available.</span>
      </div>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss mode notice"
        className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
      >
        <X className="h-5 w-5" aria-hidden="true" />
        <span>Dismiss</span>
      </button>
    </div>
  );
}
