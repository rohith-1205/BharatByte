/**
 * Calm success card shown when all steps are completed: a green tick, the
 * completion message and one button to start again. No looping animation.
 */
"use client";

import { CheckCircle2, RotateCcw } from "lucide-react";
import { motion } from "framer-motion";

interface SuccessCardProps {
  onRestart: () => void;
  inline?: boolean;
  message?: string;
  actionLabel?: string;
}

export function SuccessCard({
  onRestart,
  inline = false,
  message = "Well done. You did it yourself.",
  actionLabel = "Practice Again",
}: SuccessCardProps) {
  return (
    <motion.section
      aria-label="Success card"
      initial={inline ? { opacity: 0 } : { y: "100%" }}
      animate={inline ? { opacity: 1 } : { y: 0 }}
      exit={inline ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      className={`${
        inline
          ? "relative w-full rounded-card border border-line border-l-4 border-l-success"
          : "absolute inset-x-0 bottom-0 z-40 rounded-t-card border-t border-line"
      } flex flex-col items-center gap-4 bg-surface p-6 text-center text-ink shadow-soft`}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-soft text-success">
        <CheckCircle2 className="h-10 w-10" aria-hidden="true" />
      </div>

      <h2 className="type-section font-bold">{message}</h2>

      <button
        type="button"
        onClick={onRestart}
        className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-primary bg-primary px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-white transition-colors duration-150 ease-calm hover:bg-primary-hover"
      >
        <RotateCcw className="h-6 w-6" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    </motion.section>
  );
}
