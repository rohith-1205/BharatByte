/**
 * Voice helper BottomSheet sliding up over the bottom half of the simulated phone.
 * Houses the 88px pulsing mic button, >=24px instruction text, "Step X of 4" progress,
 * Repeat / Pause / Help buttons (>=56px tall with icon + label), and a collapse handle.
 */
"use client";

import { useState } from "react";
import {
  ChevronDown,
  HelpCircle,
  Mic,
  Pause,
  RotateCcw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { EngineMode } from "@/lib/engine";

interface BottomSheetProps {
  isOpen: boolean;
  mode: EngineMode;
  stepIndex: number;
  totalSteps: number;
  instructionText: string;
  isListening: boolean;
  showTextFallback: boolean;
  onCollapse: () => void;
  onMicTap: () => void;
  onRepeat: () => void;
  onPause: () => void;
  onHelp: () => void;
  onSubmitText: (text: string) => void;
}

export function BottomSheet({
  isOpen,
  mode,
  stepIndex,
  totalSteps,
  instructionText,
  isListening,
  showTextFallback,
  onCollapse,
  onMicTap,
  onRepeat,
  onPause,
  onHelp,
  onSubmitText,
}: BottomSheetProps) {
  const [fallbackText, setFallbackText] = useState("");

  const isSafety = mode === "safety";
  const progressLabel =
    mode === "done"
      ? `Step ${totalSteps} of ${totalSteps}`
      : `Step ${Math.min(stepIndex + 1, totalSteps)} of ${totalSteps}`;

  function handleFallbackSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fallbackText.trim()) return;
    onSubmitText(fallbackText);
    setFallbackText("");
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.section
          aria-label="Voice helper sheet"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 26, stiffness: 260 }}
          className={`absolute inset-x-0 bottom-0 z-30 flex max-h-[78%] flex-col rounded-t-3xl border-t-4 p-4 shadow-2xl ${
            isSafety
              ? "border-[#9E1629] bg-rose text-white"
              : "border-indigo bg-white text-[#1A1F36]"
          }`}
        >
          {/* Collapse handle */}
          <div className="flex items-center justify-between gap-2 pb-2">
            <span
              className={`rounded-full px-3 py-1 text-[18px] font-extrabold ${
                isSafety
                  ? "bg-white text-[#9E1629]"
                  : "bg-saffron text-[#1A1F36]"
              }`}
            >
              {progressLabel}
            </span>

            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse voice helper"
              className={`inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 py-1 text-[18px] font-bold ${
                isSafety
                  ? "bg-white/20 text-white"
                  : "bg-cream text-indigo"
              }`}
            >
              <ChevronDown className="h-5 w-5" aria-hidden="true" />
              <span>Hide</span>
            </button>
          </div>

          {/* Current instruction (>= 24px) */}
          <div
            role={isSafety ? "alert" : undefined}
            className="overflow-y-auto py-2"
          >
            {isSafety && (
              <div className="mb-2 flex items-center gap-2 text-[18px] font-extrabold">
                <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>Safety Warning</span>
              </div>
            )}
            <p className="text-[24px] font-extrabold leading-snug">
              {instructionText}
            </p>
          </div>

          {/* Giant 88px pulsing mic button */}
          <div className="my-3 flex flex-col items-center">
            <motion.button
              type="button"
              onClick={onMicTap}
              aria-label={isListening ? "Listening, tap to stop" : "Tap to speak"}
              animate={
                isListening
                  ? {
                      scale: [1, 1.07, 1],
                      boxShadow: [
                        "0 0 0 0 rgba(14, 159, 142, 0.55)",
                        "0 0 0 16px rgba(14, 159, 142, 0)",
                      ],
                    }
                  : { scale: 1, boxShadow: "0 6px 16px rgba(0, 0, 0, 0.16)" }
              }
              transition={
                isListening
                  ? { duration: 1.1, repeat: Infinity }
                  : { duration: 0.2 }
              }
              className={`flex h-[88px] w-[88px] items-center justify-center rounded-full border-4 border-white shadow-lg ${
                isListening
                  ? "bg-teal text-[#062B27]"
                  : "bg-indigo text-white"
              }`}
            >
              <Mic className="h-10 w-10" aria-hidden="true" />
            </motion.button>
            <span className="mt-1 text-[18px] font-bold">
              {isListening ? "Listening..." : "Tap mic to speak"}
            </span>
          </div>

          {/* Optional text fallback when speech repeatedly fails */}
          {showTextFallback && (
            <form onSubmit={handleFallbackSubmit} className="mb-3 flex gap-2">
              <label htmlFor="sheet-text-fallback" className="sr-only">
                Type your response
              </label>
              <input
                id="sheet-text-fallback"
                type="text"
                value={fallbackText}
                onChange={(e) => setFallbackText(e.target.value)}
                placeholder="Type here instead..."
                className="min-h-[56px] flex-1 rounded-2xl border-2 border-indigo/30 bg-cream px-3 text-[18px] text-[#1A1F36]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl bg-indigo px-4 text-[18px] font-bold text-white"
              >
                <Send className="h-5 w-5" aria-hidden="true" />
                <span>Send</span>
              </button>
            </form>
          )}

          {/* Three big action buttons (>= 56px tall with icon + label) */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={onRepeat}
              className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-indigo/25 bg-cream px-2 py-2 text-[18px] font-bold text-[#1A1F36]"
            >
              <RotateCcw className="h-5 w-5 text-indigo" aria-hidden="true" />
              <span>Repeat</span>
            </button>

            <button
              type="button"
              onClick={onPause}
              className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-teal bg-teal/20 px-2 py-2 text-[18px] font-bold text-[#062B27]"
            >
              <Pause className="h-5 w-5" aria-hidden="true" />
              <span>Pause</span>
            </button>

            <button
              type="button"
              onClick={onHelp}
              className="inline-flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl bg-saffron px-2 py-2 text-[18px] font-extrabold text-[#1A1F36]"
            >
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
              <span>Help</span>
            </button>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
