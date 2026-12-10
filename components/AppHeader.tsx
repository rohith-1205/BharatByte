/**
 * Slim top bar shared by "/" and "/practice": BharatByte logo (links home),
 * language picker, Settings button and a "For families" link to /family.
 * A saffron, indigo and teal ribbon underlines it in the brand colours.
 */
"use client";

import Link from "next/link";
import { Check, Globe, Heart, Settings as SettingsIcon, Users } from "lucide-react";
import { BharatByteMark } from "@/components/BharatByteMark";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

// Each language is shown in its own script so elders can recognise it.
const LANGUAGE_OPTIONS: Array<{ code: Lang; label: string }> = [
  { code: "en", label: "English" },
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिन्दी" },
];

interface AppHeaderProps {
  lang: Lang;
  paired?: boolean;
  onOpenMyFamily?: () => void;
  onSelectLang: (lang: Lang) => void;
  onOpenSettings: () => void;
}

export function AppHeader({
  lang,
  paired = false,
  onOpenMyFamily,
  onSelectLang,
  onOpenSettings,
}: AppHeaderProps) {
  return (
    <header className="bg-white/95 shadow-sm">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-3">
        {/* Logo: always takes the elder back to the home screen */}
        <Link
          href="/"
          aria-label="BharatByte home"
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl pr-2"
        >
          <BharatByteMark className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          <span className="text-[calc(22px*var(--text-scale))] font-extrabold tracking-tight text-indigo">
            BharatByte
          </span>
        </Link>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {/* Language picker */}
          <div
            className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            role="group"
            aria-label="Choose language"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onSelectLang(opt.code)}
                  aria-pressed={active}
                  className={`type-chip inline-flex min-h-[56px] items-center gap-1 rounded-2xl border-2 px-2.5 py-1.5 font-bold transition sm:gap-1.5 sm:px-3 ${
                    active
                      ? "border-indigo bg-indigo text-white shadow-sm"
                      : "border-[#E5DAC5] bg-cream text-[#1A1F36] hover:border-indigo"
                  }`}
                >
                  <Globe className="h-4 w-4" aria-hidden="true" />
                  <span>{opt.label}</span>
                  {active && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {paired && onOpenMyFamily && (
            <button
              type="button"
              onClick={onOpenMyFamily}
              aria-label={MESSAGES.myFamilyTitle[lang]}
              className="type-chip inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#0E9F8E] bg-[#E6FBF7] px-3 py-1.5 font-extrabold text-[#065E53] hover:brightness-95"
            >
              <Heart className="h-4 w-4 shrink-0 text-[#0E9F8E]" aria-hidden="true" />
              <span>{MESSAGES.myFamilyTitle[lang]}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open settings"
            className="type-chip inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border-2 border-[#E5DAC5] bg-white px-3 py-1.5 font-bold text-indigo hover:border-indigo"
          >
            <SettingsIcon className="h-4 w-4" aria-hidden="true" />
            <span>Settings</span>
          </button>

          <Link
            href="/family"
            aria-label="For families"
            className="type-chip inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl bg-teal px-3 py-1.5 font-extrabold text-[#062B27] shadow-sm hover:brightness-95"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>For families</span>
          </Link>
        </div>
      </div>

      {/* Brand ribbon: saffron, indigo, teal */}
      <div
        aria-hidden="true"
        className="h-[4px] w-full bg-gradient-to-r from-saffron via-indigo to-teal"
      />
    </header>
  );
}
