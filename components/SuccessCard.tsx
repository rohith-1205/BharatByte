/**
 * Teal (#0E9F8E) success card shown when all steps are completed.
 * Features a large tick, "Well done! You did it yourself.", and a small confetti animation.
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

const CONFETTI_PIECES = [
  { x: -75, y: -55, color: "#F28C28", delay: 0 },
  { x: -35, y: -70, color: "#2B3A8F", delay: 0.08 },
  { x: 0, y: -78, color: "#FFFFFF", delay: 0.04 },
  { x: 40, y: -68, color: "#F28C28", delay: 0.12 },
  { x: 75, y: -50, color: "#2B3A8F", delay: 0.06 },
  { x: -55, y: -35, color: "#FFF8EE", delay: 0.14 },
  { x: 58, y: -35, color: "#FFF8EE", delay: 0.1 },
];

export function SuccessCard({
  onRestart,
  inline = false,
  message = "Well done! You did it yourself.",
  actionLabel = "Practice Again",
}: SuccessCardProps) {
  return (
    <motion.section
      aria-label="Success card"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 24, stiffness: 240 }}
      className={`${
        inline
          ? "relative w-full rounded-3xl border-2 border-[#062B27]"
          : "absolute inset-x-0 bottom-0 z-40 rounded-t-3xl border-t-4 border-[#062B27]"
      } flex flex-col items-center gap-3 overflow-hidden bg-teal px-5 py-5 text-center text-[#062B27] shadow-2xl`}
    >
      <div className="relative flex items-center justify-center pt-2">
        {CONFETTI_PIECES.map((piece, idx) => (
          <motion.span
            key={idx}
            aria-hidden="true"
            initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
            animate={{
              opacity: [0, 1, 1, 0],
              x: piece.x,
              y: piece.y,
              scale: [0.4, 1.15, 1],
            }}
            transition={{
              duration: 1.4,
              delay: piece.delay,
              repeat: Infinity,
              repeatDelay: 1.2,
            }}
            style={{ backgroundColor: piece.color }}
            className="absolute h-3 w-3 rounded-full"
          />
        ))}

        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#0A6E62] shadow-md">
          <CheckCircle2 className="h-12 w-12" aria-hidden="true" />
        </div>
      </div>

      <h2 className="text-[26px] font-extrabold leading-snug">{message}</h2>

      <button
        type="button"
        onClick={onRestart}
        className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-[18px] font-extrabold text-indigo shadow"
      >
        <RotateCcw className="h-5 w-5" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    </motion.section>
  );
}
