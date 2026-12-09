/**
 * Tappable guide chips dynamically built from all loaded guides (official + any
 * future family-taught guides), plus a "Tell my family" fallback chip.
 */
"use client";

import { BookOpen, Users } from "lucide-react";
import { ALL_GUIDES } from "@/lib/guides";
import { MESSAGES } from "@/lib/messages";
import type { Guide, Lang } from "@/lib/types";

interface AvailableGuideChipsProps {
  lang: Lang;
  guides?: Guide[];
  onSelectGuide: (guideId: string) => void;
  onTellFamily: () => void;
}

export function AvailableGuideChips({
  lang,
  guides = ALL_GUIDES,
  onSelectGuide,
  onTellFamily,
}: AvailableGuideChipsProps) {
  return (
    <div
      role="group"
      aria-label="Available tasks"
      className="mt-2 flex flex-wrap gap-2"
    >
      {guides.map((guide) => (
        <button
          key={guide.guide_id}
          type="button"
          onClick={() => onSelectGuide(guide.guide_id)}
          className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-left font-extrabold text-indigo transition hover:border-indigo hover:bg-indigo hover:text-white"
        >
          <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{guide.title[lang]}</span>
        </button>
      ))}

      <button
        type="button"
        onClick={onTellFamily}
        aria-label="Tell my family"
        className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-saffron px-4 py-2 font-extrabold text-[#1A1F36] shadow-sm transition hover:brightness-95"
      >
        <Users className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>{MESSAGES.tellMyFamilyBtn[lang]}</span>
      </button>
    </div>
  );
}
