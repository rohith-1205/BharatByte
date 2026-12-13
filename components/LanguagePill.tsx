/**
 * Compact language switcher for the header band: a pill with the current language
 * and a chevron. Tapping it opens the three languages, each in its own script.
 * Closes on choice, outside tap or Escape. The group keeps the "Choose language" name.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import type { Lang } from "@/lib/types";

export const LANGUAGE_OPTIONS: ReadonlyArray<{ value: Lang; label: string }> = [
  { value: "en", label: "English" },
  { value: "ta", label: "தமிழ்" },
  { value: "hi", label: "हिन्दी" },
];

interface LanguagePillProps {
  lang: Lang;
  onSelectLang: (lang: Lang) => void;
  className?: string;
}

export function LanguagePill({ lang, onSelectLang, className = "" }: LanguagePillProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = LANGUAGE_OPTIONS.find((o) => o.value === lang) ?? LANGUAGE_OPTIONS[0];

  // Close on a tap outside or on Escape.
  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function choose(next: Lang) {
    setOpen(false);
    onSelectLang(next);
    triggerRef.current?.focus();
  }

  return (
    <div ref={wrapRef} role="group" aria-label={MESSAGES.languageGroupLabel[lang]} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${MESSAGES.changeLanguageAria[lang]}: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[60px] items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 sm:px-4 text-[calc(18px*var(--text-scale))] font-bold text-white transition-colors duration-150 ease-calm hover:bg-white/20"
      >
        <Languages className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden="true" />
        <span>{current.label}</span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 transition-transform duration-150 ease-calm ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="bb-language-menu absolute right-0 top-full z-[60] mt-2 w-52 max-w-[calc(100vw-2rem)] space-y-1 rounded-card border border-line bg-surface p-2 shadow-soft">
          {LANGUAGE_OPTIONS.map((option) => {
            const active = option.value === lang;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => choose(option.value)}
                className={`flex min-h-[60px] w-full items-center justify-between gap-2 rounded-control px-4 text-[calc(20px*var(--text-scale))] font-bold transition-colors duration-150 ease-calm ${
                  active ? "bg-primary/10 text-primary" : "text-ink hover:bg-page"
                }`}
              >
                <span>{option.label}</span>
                {active && <Check className="h-5 w-5 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
