/**
 * Live conversation transcript panel displayed beside the phone on wide screens
 * and below the phone on narrow screens. Shows user and BharatByte lines with language tags
 * and an optional "AI assist" badge when LLM interpretation assisted a turn.
 */
"use client";

import { MessageSquare } from "lucide-react";
import type { Lang } from "@/lib/types";

export interface TranscriptEntry {
  id: string;
  speaker: "user" | "assistant";
  text: string;
  lang: Lang;
  usedAiAssist?: boolean;
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
}

const LANG_LABEL: Record<Lang, string> = {
  en: "EN",
  ta: "தமிழ்",
  hi: "हिन्दी",
};

export function TranscriptPanel({ entries }: TranscriptPanelProps) {
  return (
    <section
      aria-label="Conversation transcript"
      className="flex w-full flex-col rounded-3xl border-2 border-indigo/20 bg-white p-6 shadow-lg"
    >
      <div className="flex items-center gap-3 border-b-2 border-cream pb-4">
        <MessageSquare className="h-7 w-7 text-indigo" aria-hidden="true" />
        <h2 className="text-[24px] font-extrabold text-indigo">
          Live Conversation
        </h2>
      </div>

      {entries.length === 0 ? (
        <p className="mt-5 text-[18px] font-medium text-[#1A1F36]/80">
          Tap the saffron mic bubble on the phone and ask to change your{" "}
          <strong>Swiggy address</strong>, make a{" "}
          <strong>WhatsApp video call</strong>, or <strong>book an Uber</strong>
          .
        </p>
      ) : (
        <ul className="mt-4 max-h-[560px] space-y-3 overflow-y-auto pr-1">
          {entries.map((entry) => {
            const isUser = entry.speaker === "user";
            return (
              <li
                key={entry.id}
                className={`rounded-2xl border-2 p-4 ${
                  isUser
                    ? "border-saffron/60 bg-cream"
                    : "border-indigo/20 bg-[#F4F6FF]"
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[18px] font-extrabold text-indigo">
                    {isUser ? "You" : "BharatByte"}
                  </span>
                  <div className="flex items-center gap-2">
                    {!isUser && entry.usedAiAssist && (
                      <span className="rounded-full bg-saffron/30 px-2.5 py-0.5 text-[14px] font-extrabold text-[#1A1F36]">
                        AI assist
                      </span>
                    )}
                    <span className="rounded-full bg-white px-3 py-0.5 text-[18px] font-bold text-[#1A1F36] ring-1 ring-indigo/20">
                      {LANG_LABEL[entry.lang]}
                    </span>
                  </div>
                </div>
                <p className="text-[18px] font-medium leading-relaxed text-[#1A1F36]">
                  {entry.text}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
