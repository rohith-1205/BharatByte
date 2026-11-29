/**
 * Live conversation panel styled as a right/left chat thread with BharatByteMark,
 * English subtitles below Tamil/Hindi turns, "Demo" badge without text prefixes,
 * smooth auto-scroll unless the user scrolled up, and an "Under the hood" toggle.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Cpu, MessageSquare } from "lucide-react";
import { motion } from "framer-motion";
import { BharatByteMark } from "@/components/BharatByteMark";
import type { ReplyKind } from "@/lib/engine";
import type { Lang } from "@/lib/types";

export interface TurnTrace {
  heardRedacted: string;
  safetyStatus: string;
  matchedLabel: string;
  source: "rules" | "AI assist";
}

export interface TranscriptEntry {
  id: string;
  speaker: "user" | "assistant";
  speakerLabel?: string;
  isDemo?: boolean;
  text: string;
  englishSubtitle?: string | null;
  lang: Lang;
  replyKind?: ReplyKind;
  usedAiAssist?: boolean;
  trace?: TurnTrace;
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
  onExampleClick?: (phrase: string) => void;
}

const LANG_LABEL: Record<Lang, string> = {
  en: "EN",
  ta: "தமிழ்",
  hi: "हिन्दी",
};

const EXAMPLE_CHIPS = [
  "Swiggy address maathanum",
  "Amma-ku video call pannanum",
  "मुझे ऑटो बुक करना है",
];

export function TranscriptPanel({
  entries,
  onExampleClick,
}: TranscriptPanelProps) {
  const [showUnderHood, setShowUnderHood] = useState(false);
  const listRef = useRef<HTMLUListElement | null>(null);
  const userScrolledUpRef = useRef(false);

  function handleListScroll() {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    userScrolledUpRef.current = distanceFromBottom > 40;
  }

  useEffect(() => {
    if (entries.length === 0) {
      userScrolledUpRef.current = false;
      return;
    }
    const el = listRef.current;
    if (el && !userScrolledUpRef.current) {
      el.scrollTo?.({
        top: el.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [entries.length]);

  return (
    <section
      aria-label="Conversation transcript"
      className="bb-card flex w-full flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DAC5] pb-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="h-7 w-7 text-indigo" aria-hidden="true" />
          <h2 className="type-section text-indigo">Live Conversation</h2>
        </div>

        <button
          type="button"
          onClick={() => setShowUnderHood((prev) => !prev)}
          aria-pressed={showUnderHood}
          aria-label="Toggle under the hood trace"
          className={`type-chip inline-flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 py-2 font-extrabold transition ${showUnderHood
              ? "border-indigo bg-indigo text-white shadow-sm"
              : "border-[#E5DAC5] bg-cream text-indigo hover:border-indigo"
            }`}
        >
          <Cpu className="h-5 w-5" aria-hidden="true" />
          <span>Under the hood</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="mt-6 space-y-4">
          <p className="type-body font-medium text-[#1A1F36]/85">
            Tap the saffron bubble on the phone, pick a story below, or try one
            of these phrases right now:
          </p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_CHIPS.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onExampleClick?.(phrase)}
                aria-label={`Try phrase: ${phrase}`}
                className="type-body inline-flex min-h-[56px] items-center rounded-2xl border border-[#E5DAC5] bg-cream px-4 py-2 font-bold text-indigo transition hover:border-indigo hover:bg-indigo hover:text-white"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul
          ref={listRef}
          onScroll={handleListScroll}
          className="mt-4 max-h-[540px] space-y-3 overflow-y-auto pr-1"
        >
          {entries.map((entry) => {
            const isUser = entry.speaker === "user";
            const isSafety = !isUser && entry.replyKind === "safety";
            const isSuccess = !isUser && entry.replyKind === "success";
            const showSubtitle =
              Boolean(entry.englishSubtitle) &&
              entry.englishSubtitle !== entry.text &&
              (entry.lang !== "en" || isUser);

            const bubbleStyle = isUser
              ? "border-[#E8B878] bg-cream text-[#1A1F36]"
              : isSafety
                ? "border-2 border-rose bg-[#FFF1F3] text-[#1A1F36]"
                : isSuccess
                  ? "border-teal bg-teal/15 text-[#062B27]"
                  : "border-[#DCE2FA] bg-[#F4F6FF] text-[#1A1F36]";

            return (
              <motion.li
                key={entry.id}
                initial={{ opacity: 0, x: isUser ? 14 : -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`w-full max-w-[92%] rounded-[16px] border p-4 ${bubbleStyle}`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="type-body inline-flex items-center gap-2 font-extrabold text-indigo">
                      {!isUser && <BharatByteMark className="h-6 w-6" />}
                      <span>
                        {isUser
                          ? (entry.speakerLabel ?? "Kamala said")
                          : "BharatByte"}
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {isUser && entry.isDemo && (
                        <span className="type-meta rounded-full bg-saffron/35 px-2.5 py-0.5 font-extrabold text-[#1A1F36]">
                          Demo
                        </span>
                      )}
                      {!isUser && entry.usedAiAssist && (
                        <span className="type-meta rounded-full bg-saffron/30 px-2.5 py-0.5 font-extrabold text-[#1A1F36]">
                          AI assist
                        </span>
                      )}
                      <span className="type-chip rounded-full border border-[#E5DAC5] bg-white px-3 py-0.5 font-bold text-[#1A1F36]">
                        {LANG_LABEL[entry.lang]}
                      </span>
                    </div>
                  </div>

                  <p className="type-body font-medium leading-relaxed">
                    {entry.text}
                  </p>

                  {showSubtitle && (
                    <p className="type-meta mt-1 font-medium text-[#475569]">
                      {entry.englishSubtitle}
                    </p>
                  )}

                  {showUnderHood && !isUser && entry.trace && (
                    <div
                      aria-label="Turn decision pipeline"
                      className="type-meta mt-3 rounded-xl border border-[#E5DAC5] bg-white/95 px-3 py-2 font-semibold text-[#1A1F36]"
                    >
                      <span className="text-indigo">Heard (redacted):</span>{" "}
                      {entry.trace.heardRedacted} {" -> "}
                      <span className="text-indigo">Safety check:</span>{" "}
                      {entry.trace.safetyStatus} {" -> "}
                      <span className="text-indigo">Matched:</span>{" "}
                      {entry.trace.matchedLabel} {" -> "}
                      <span className="text-indigo">Source:</span>{" "}
                      {entry.trace.source}
                    </div>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
