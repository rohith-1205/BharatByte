/**
 * Top navigation bar with BharatByte title, language switcher (English/Tamil/Hindi),
 * voice mute/unmute toggle, and optional server AI key status indicator.
 */
"use client";

import { Globe, Volume2, VolumeX, ShieldCheck } from "lucide-react";
import type { LanguageCode } from "@/lib/types";
import type { ProviderStatus } from "@/lib/serverConfig";

interface LanguageBarProps {
  language: LanguageCode;
  voiceEnabled: boolean;
  providerStatus: ProviderStatus | null;
  onSelectLanguage: (lang: LanguageCode) => void;
  onToggleVoice: () => void;
}

const LANGUAGE_OPTIONS: Array<{ code: LanguageCode; label: string }> = [
  { code: "en", label: "English" },
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिन्दी" },
];

export function LanguageBar({
  language,
  voiceEnabled,
  providerStatus,
  onSelectLanguage,
  onToggleVoice,
}: LanguageBarProps) {
  const modeLabel =
    providerStatus?.mode === "enhanced"
      ? "Optional AI: Ready"
      : "Offline Mode (No Keys Needed)";

  return (
    <header className="w-full border-b-2 border-[#2B3A8F]/15 bg-white/90 px-4 py-4 shadow-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2B3A8F] text-white shadow">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-[24px] font-extrabold leading-tight text-[#2B3A8F]">
              BharatByte
            </h1>
            <p className="text-[18px] font-medium text-[#1A1F36]/80">
              {modeLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onSelectLanguage(opt.code)}
                aria-pressed={active}
                className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold transition ${
                  active
                    ? "border-[#2B3A8F] bg-[#2B3A8F] text-white shadow"
                    : "border-[#2B3A8F]/30 bg-[#FFF8EE] text-[#1A1F36] hover:border-[#2B3A8F]"
                }`}
              >
                <Globe className="h-5 w-5" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onToggleVoice}
            aria-pressed={voiceEnabled}
            className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold transition ${
              voiceEnabled
                ? "border-[#0E9F8E] bg-[#0E9F8E] text-[#062B27] shadow"
                : "border-[#1A1F36]/30 bg-white text-[#1A1F36]"
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-5 w-5" aria-hidden="true" />
            )}
            <span>{voiceEnabled ? "Voice On" : "Voice Off"}</span>
          </button>
        </div>
      </div>

      {providerStatus && (
        <div className="mx-auto mt-2 flex max-w-6xl flex-wrap items-center gap-4 text-[18px] text-[#1A1F36]/80">
          <span>
            OpenAI: <strong>{providerStatus.openai}</strong>
          </span>
          <span>•</span>
          <span>
            Gemini: <strong>{providerStatus.gemini}</strong>
          </span>
        </div>
      )}
    </header>
  );
}
