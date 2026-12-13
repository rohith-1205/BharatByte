/**
 * Tappable guide chips dynamically built from all loaded guides (official + any
 * future family-taught guides), plus a "Tell my family" fallback chip.
 * When `teachRequestText` is given (unknown task on a paired phone), an
 * "Ask my family to teach me" card is shown above the chips.
 */
"use client";

import { BookOpen, Users } from "lucide-react";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import { HomeAiAsk } from "@/components/HomeAiAsk";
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
  /** Home-only: shows the optional answer flow for an unknown, redacted request. */
  homeAiQuestion?: string | null;
  homeAiLang?: Lang | null;
  llmAvailable?: boolean;
  paired?: boolean;
  proofMode?: boolean;
  onFallbackToHandoff?: () => void;
}

export function AvailableGuideChips({
  lang,
  guides,
  onSelectGuide,
  onTellFamily,
  teachRequestText = null,
  contacts = [],
  homeAiQuestion = null,
  homeAiLang = null,
  llmAvailable = false,
  paired = false,
  proofMode = false,
  onFallbackToHandoff = () => {},
}: AvailableGuideChipsProps) {
  const resolvedGuides = guides ?? getAllGuides();

  return (
    <>
      {teachRequestText && (
        <AskFamilyToTeach
          key={teachRequestText}
          lang={homeAiLang ?? lang}
          requestText={teachRequestText}
          contacts={contacts}
        />
      )}
      {homeAiQuestion && (
        <HomeAiAsk
          key={homeAiQuestion}
          question={homeAiQuestion}
          lang={lang}
          utteranceLang={homeAiLang}
          llmAvailable={llmAvailable}
          paired={paired}
          contacts={contacts}
          proofMode={proofMode}
          onFallbackToHandoff={onFallbackToHandoff}
          onSelectGuide={onSelectGuide}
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
              className="type-body inline-flex min-h-14 flex-wrap items-center gap-2 rounded-control border border-primary/25 bg-page px-4 py-2 text-left font-bold text-primary transition-[colors,transform] duration-100 ease-out hover:border-primary hover:bg-primary hover:text-white active:scale-[0.98] motion-reduce:transform-none"
            >
              <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
              {guide.source === "family" && (
                <span className="rounded-full bg-success/20 px-2.5 py-0.5 text-[16px] font-bold text-success-ink">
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
          className="type-body inline-flex min-h-[60px] items-center gap-2 rounded-control bg-primary px-4 py-2 font-bold text-white shadow-soft transition-colors hover:bg-primary-hover"
        >
          <Users className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.tellMyFamilyBtn[lang]}</span>
        </button>
      </div>
    </>
  );
}
