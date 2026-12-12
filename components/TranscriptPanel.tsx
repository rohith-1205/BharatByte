/**
 * Live conversation panel styled as a right/left chat thread with BharatByteMark,
 * English subtitles below Tamil/Hindi turns, smooth auto-scroll unless the user scrolled up, and an "Under the hood" toggle.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Cpu, MessageSquare } from "lucide-react";
import { motion } from "framer-motion";
import { BharatByteMark } from "@/components/BharatByteMark";
import type { ReplyKind } from "@/lib/engine";
import type { Lang } from "@/lib/types";

export interface TurnProof {
  route: "rule" | "AI" | "guard-rejected";
  langSource: string;
  sttSource: string;
  latencyMs: number;
}

export interface TurnTrace {
  heardRedacted: string;
  safetyStatus: string;
  matchedLabel: string;
  source: "rules" | "AI assist";
}

export interface TranscriptEntry {
  id: string;
  speaker: "user" | "assistant";
  text: string;
  englishSubtitle?: string | null;
  lang: Lang;
  replyKind?: ReplyKind;
  usedAiAssist?: boolean;
  trace?: TurnTrace;
  proof?: TurnProof;
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
  proofMode?: boolean;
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
  proofMode = false,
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="h-7 w-7 text-primary" aria-hidden="true" />
          <h2 className="type-section text-primary">Live Conversation</h2>
        </div>

        <button
          type="button"
          onClick={() => setShowUnderHood((prev) => !prev)}
          aria-pressed={showUnderHood}
          aria-label="Toggle under the hood trace"
          className={`type-chip inline-flex min-h-[48px] items-center gap-2 rounded-control border px-4 py-2 font-bold transition-colors ${showUnderHood
              ? "border-primary bg-primary text-white shadow-soft"
              : "border-line bg-page text-primary hover:border-primary"
            }`}
        >
          <Cpu className="h-5 w-5" aria-hidden="true" />
          <span>Under the hood</span>
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="mt-6 space-y-4">
          <p className="type-body font-medium text-ink/85">
            Tap the orange bubble on the phone, or try one of these phrases:
          </p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLE_CHIPS.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onExampleClick?.(phrase)}
                aria-label={`Try phrase: ${phrase}`}
                className="type-body inline-flex min-h-[60px] items-center rounded-control border border-line bg-page px-4 py-2 font-bold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-white"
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
              ? "border-line bg-page text-ink"
              : isSafety
                ? "border-2 border-danger bg-danger-soft text-ink"
                : isSuccess
                  ? "border-success bg-success/15 text-success-ink"
                  : "border-primary-soft bg-primary-soft text-ink";

            return (
              <motion.li
                key={entry.id}
                initial={{ opacity: 0, x: isUser ? 14 : -14 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`w-full max-w-[92%] rounded-card border p-4 ${bubbleStyle}`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="type-body inline-flex items-center gap-2 font-bold text-primary">
                      {!isUser && <BharatByteMark className="h-6 w-6" />}
                      <span>
                        {isUser ? "You said" : "BharatByte"}
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isUser && entry.usedAiAssist && (
                        <span className="type-meta rounded-full border border-line bg-surface px-2.5 py-0.5 font-bold text-muted">
                          AI assist
                        </span>
                      )}
                      <span className="type-chip rounded-full border border-line bg-surface px-3 py-0.5 font-bold text-ink">
                        {LANG_LABEL[entry.lang]}
                      </span>
                    </div>
                  </div>

                  <p className="type-body font-medium leading-relaxed">
                    {entry.text}
                  </p>

                  {showSubtitle && (
                    <p className="type-meta mt-1 font-medium text-muted">
                      {entry.englishSubtitle}
                    </p>
                  )}

                  {showUnderHood && !isUser && entry.trace && (
                    <div
                      aria-label="Turn decision pipeline"
                      className="type-meta mt-3 rounded-control border border-line bg-white/95 px-3 py-2 font-medium text-ink"
                    >
                      <span className="text-primary">Heard (redacted):</span>{" "}
                      {entry.trace.heardRedacted} {" -> "}
                      <span className="text-primary">Safety check:</span>{" "}
                      {entry.trace.safetyStatus} {" -> "}
                      <span className="text-primary">Matched:</span>{" "}
                      {entry.trace.matchedLabel} {" -> "}
                      <span className="text-primary">Source:</span>{" "}
                      {entry.trace.source}
                    </div>
                  )}

                  {proofMode && !isUser && entry.proof && (
                    <p
                      data-testid="proof-mode-chip"
                      className="mt-2 inline-block rounded-control border border-line bg-white px-2.5 py-1 font-mono text-[13px] font-bold text-primary"
                    >
                      {`route: ${entry.proof.route} | lang: ${entry.proof.langSource} | stt: ${entry.proof.sttSource} | ${entry.proof.latencyMs}ms`}
                    </p>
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
