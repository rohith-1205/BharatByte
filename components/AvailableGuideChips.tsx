/**
 * Tappable guide chips dynamically built from all loaded guides (official + any
 * future family-taught guides), plus a "Tell my family" fallback chip.
 * When `teachRequestText` is given (unknown task on a paired phone), an
 * "Ask my family to teach me" card is shown above the chips.
 */
"use client";

import { BookOpen, Users } from "lucide-react";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { getAllGuides } from "@/lib/guides";
import { MESSAGES } from "@/lib/messages";
import type { Guide, Lang } from "@/lib/types";

interface AvailableGuideChipsProps {
  lang: Lang;
  guides?: Guide[];
  onSelectGuide: (guideId: string) => void;
  onTellFamily: () => void;
  /** Cleaned "what I want to learn" text; null/undefined hides the teach option. */
  teachRequestText?: string | null;
  contacts?: readonly FamilyContactView[];
}

export function AvailableGuideChips({
  lang,
  guides,
  onSelectGuide,
  onTellFamily,
  teachRequestText = null,
  contacts = [],
}: AvailableGuideChipsProps) {
  const resolvedGuides = guides ?? getAllGuides();

  return (
    <>
      {teachRequestText && (
        <AskFamilyToTeach
          key={teachRequestText}
          lang={lang}
          requestText={teachRequestText}
          contacts={contacts}
        />
      )}
      <div
        role="group"
        aria-label="Available tasks"
        className="mt-2 flex flex-wrap gap-2"
      >
        {resolvedGuides.map((guide) => {
          const displayLang =
            guide.source === "family" && guide.languages?.[0]
              ? guide.languages[0]
              : lang;
          const label = guide.title[displayLang] ?? guide.title[lang];

          return (
            <button
              key={guide.guide_id}
              type="button"
              onClick={() => onSelectGuide(guide.guide_id)}
              aria-label={label}
              className="type-body inline-flex min-h-[56px] flex-wrap items-center gap-2 rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-left font-extrabold text-indigo transition hover:border-indigo hover:bg-indigo hover:text-white"
            >
              <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              {guide.source === "family" && (
                <span className="rounded-full bg-teal/20 px-2.5 py-0.5 text-[13px] font-extrabold text-[#065E53]">
                  From your family
                </span>
              )}
            </button>
          );
        })}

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
    </>
  );
}
