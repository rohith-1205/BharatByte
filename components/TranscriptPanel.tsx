/**
 * Live conversation panel styled as a right/left chat thread with BharatByteMark,
 * safety (rose) & success (teal) turn styling, clickable empty-state example chips,
 * and an "Under the hood" toggle showing the deterministic code-vs-AI pipeline trace.
 */
"use client";

import { useState } from "react";
import { Cpu, MessageSquare } from "lucide-react";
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
  text: string;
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

  return (
    <section
      aria-label="Conversation transcript"
      className="flex w-full flex-col rounded-3xl border-2 border-indigo/20 bg-white p-6 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-cream pb-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="h-7 w-7 text-indigo" aria-hidden="true" />
          <h2 className="text-[24px] font-extrabold text-indigo">
            Live Conversation
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowUnderHood((prev) => !prev)}
          aria-pressed={showUnderHood}
          aria-label="Toggle under the hood trace"
          className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[16px] font-extrabold transition ${
            showUnderHood
              ? "border-indigo bg-indigo text-white shadow-sm"
              : "border-indigo/25 bg-cream text-indigo hover:border-indigo"
          }`}
        >
          <Cpu className="h-5 w-5" aria-hidden="true" />
          <span>Under the hood</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="mt-5 space-y-4">
          <p className="text-[18px] font-medium text-[#1A1F36]/85">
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
                className="inline-flex min-h-[56px] items-center rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-[18px] font-bold text-indigo transition hover:border-indigo hover:bg-indigo hover:text-white"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul className="mt-4 max-h-[540px] space-y-3 overflow-y-auto pr-1">
          {entries.map((entry) => {
            const isUser = entry.speaker === "user";
            const isSafety = !isUser && entry.replyKind === "safety";
            const isSuccess = !isUser && entry.replyKind === "success";

            const bubbleStyle = isUser
              ? "border-saffron/70 bg-cream text-[#1A1F36]"
              : isSafety
                ? "border-rose bg-[#FFF1F3] text-[#1A1F36]"
                : isSuccess
                  ? "border-teal bg-teal/15 text-[#062B27]"
                  : "border-indigo/20 bg-[#F4F6FF] text-[#1A1F36]";

            return (
              <li
                key={entry.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`w-full max-w-[92%] rounded-2xl border-2 p-4 ${bubbleStyle}`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[18px] font-extrabold text-indigo">
                      {!isUser && <BharatByteMark className="h-6 w-6" />}
                      <span>
                        {isUser
                          ? (entry.speakerLabel ?? "Kamala said")
                          : "BharatByte"}
                      </span>
                    </span>

                    <div className="flex items-center gap-2">
                      {!isUser && entry.usedAiAssist && (
                        <span className="rounded-full bg-saffron/30 px-2.5 py-0.5 text-[14px] font-extrabold text-[#1A1F36]">
                          AI assist
                        </span>
                      )}
                      <span className="rounded-full bg-white px-3 py-0.5 text-[16px] font-bold text-[#1A1F36] ring-1 ring-indigo/20">
                        {LANG_LABEL[entry.lang]}
                      </span>
                    </div>
                  </div>

                  <p className="text-[18px] font-medium leading-relaxed">
                    {entry.text}
                  </p>

                  {showUnderHood && !isUser && entry.trace && (
                    <div
                      aria-label="Turn decision pipeline"
                      className="mt-3 rounded-xl border border-indigo/20 bg-white/90 px-3 py-2 text-[14px] font-semibold text-[#1A1F36]"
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
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
