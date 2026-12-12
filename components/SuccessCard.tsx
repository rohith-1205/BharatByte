/**
 * Calm success card shown when all steps are completed: a peacock circle + tick inside a
 * Kolam whose petals draw sequentially (400ms each), display-font completion title,
 * optional "Next time, say ..." phrase hint, and outline Back button.
 */
"use client";

import { CheckCircle2, RotateCcw } from "lucide-react";
import { motion } from "framer-motion";
import { Kolam } from "@/components/ui/Kolam";
import { buttonClasses } from "@/components/ui/Button";
import { formatCompletionTitle, formatNextTimeHint } from "@/lib/messages";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
import type { Lang } from "@/lib/types";

interface SuccessCardProps {
  onRestart: () => void;
  inline?: boolean;
  lang?: Lang;
  stepCount?: number;
  startPhrase?: string | null;
  message?: string;
  actionLabel?: string;
}

export function SuccessCard({
  onRestart,
  inline = false,
  lang = "en",
  stepCount,
  startPhrase = null,
  message = "Well done. You did it yourself.",
  actionLabel = "Practice Again",
}: SuccessCardProps) {
  const titleText =
    typeof stepCount === "number" && stepCount > 0
      ? formatCompletionTitle(lang, stepCount)
      : message;
  const showDetailLine = Boolean(
    typeof stepCount === "number" && stepCount > 0 && message && message !== titleText
  );

  return (
    <motion.section
      aria-label="Success card"
      initial={inline ? { opacity: 0, y: MOTION_TIMINGS.cardFadeUpY } : { y: "100%" }}
      animate={inline ? { opacity: 1, y: 0 } : { y: 0 }}
      exit={inline ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: MOTION_TIMINGS.sheetSlideSec, ease: EASE_OUT }}
      className={`${
        inline
          ? "relative w-full rounded-[24px] border border-line border-l-4 border-l-success"
          : "absolute inset-x-0 bottom-0 z-40 rounded-t-[24px] border-t border-line pb-[calc(24px+env(safe-area-inset-bottom))]"
      } flex flex-col items-center gap-4 bg-surface p-6 text-center text-ink shadow-soft`}
    >
      <div className="relative flex h-[144px] w-[144px] items-center justify-center">
        <Kolam
          size={144}
          color="#0D7A6C"
          opacity={0.35}
          animatePetals
          petalDurationMs={MOTION_TIMINGS.kolamPetalMs}
          className="pointer-events-none absolute inset-0"
        />
        <motion.div
          initial={{ scale: 0.75, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: MOTION_TIMINGS.completionTickSec, ease: EASE_OUT }}
          className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-success text-white shadow-soft"
        >
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
        </motion.div>
      </div>

      <h2 className="font-display text-[calc(26px*var(--text-scale))] leading-snug text-ink">
        {titleText}
      </h2>

      {showDetailLine && (
        <p className="type-body text-muted">{message}</p>
      )}

      {startPhrase && (
        <p className="type-body rounded-control border border-line bg-page px-4 py-3 text-ink">
          {formatNextTimeHint(lang, startPhrase)}
        </p>
      )}

      <button
        type="button"
        onClick={onRestart}
        className={buttonClasses("secondary", "elder", true)}
      >
        <RotateCcw className="h-6 w-6" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    </motion.section>
  );
}
