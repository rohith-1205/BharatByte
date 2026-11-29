/**
 * Compact Voice helper BottomSheet (~40% of phone height by default) sitting over
 * the bottom edge of the simulated phone so the highlighted target button above
 * stays clearly visible. Supports English subtitle underneath non-English copy.
 */
"use client";

import { useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  HelpCircle,
  Mic,
  Pause,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import type { EngineMode } from "@/lib/engine";
import type { Lang } from "@/lib/types";

interface BottomSheetProps {
  isOpen: boolean;
  mode: EngineMode;
  lang: Lang;
  stepIndex: number;
  totalSteps: number;
  instructionText: string;
  englishSubtitle?: string | null;
  isListening: boolean;
  showTextFallback: boolean;
  missingVoiceNote: string | null;
  visionAvailable?: boolean;
  isReadingScreenshot?: boolean;
  screenshotError?: string | null;
  onShareScreenshot?: (file: File) => void;
  onCollapse: () => void;
  onMicTap: () => void;
  onDone: () => void;
  onRepeat: () => void;
  onPause: () => void;
  onHelp: () => void;
  onSubmitText: (text: string) => void;
}

export function BottomSheet({
  isOpen,
  mode,
  lang,
  stepIndex,
  totalSteps,
  instructionText,
  englishSubtitle = null,
  isListening,
  showTextFallback,
  missingVoiceNote,
  visionAvailable = false,
  isReadingScreenshot = false,
  screenshotError = null,
  onShareScreenshot,
  onCollapse,
  onMicTap,
  onDone,
  onRepeat,
  onPause,
  onHelp,
  onSubmitText,
}: BottomSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const isSafety = mode === "safety";
  const showScreenshotOption = mode === "awaiting_screen" && visionAvailable;
  const showEnglishSub =
    Boolean(englishSubtitle) &&
    lang !== "en" &&
    englishSubtitle !== instructionText;
  const progressLabel =
    mode === "done"
      ? `Step ${totalSteps} of ${totalSteps}`
      : `Step ${Math.min(stepIndex + 1, totalSteps)} of ${totalSteps}`;

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      setLocalError("Image must be 4 MB or smaller.");
      return;
    }

    setLocalError(null);
    onShareScreenshot?.(file);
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
          className={`absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-y-auto rounded-t-3xl border-t-4 px-4 py-3 shadow-2xl ${
            showTextFallback || showScreenshotOption
              ? "max-h-[58%]"
              : "max-h-[42%]"
          } ${
            isSafety
              ? "border-[#9E1629] bg-rose text-white"
              : "border-indigo bg-white text-[#1A1F36]"
          }`}
        >
          {/* Compact header row: step badge + hide button */}
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <span
              className={`type-chip rounded-full px-3 py-0.5 font-extrabold ${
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
              className={`type-chip inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 py-1 font-bold ${
                isSafety ? "bg-white/20 text-white" : "bg-cream text-indigo"
              }`}
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
              <span>Hide</span>
            </button>
          </div>

          {/* Current instruction (>= 24px) + smaller English subtitle */}
          <div role={isSafety ? "alert" : undefined} className="py-0.5">
            {isSafety && (
              <div className="type-chip mb-1 flex items-center gap-1.5 font-extrabold">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Safety Warning</span>
              </div>
            )}
            <p className="type-instruction leading-snug">{instructionText}</p>
            {showEnglishSub && (
              <p
                className={`type-meta mt-0.5 font-medium ${
                  isSafety ? "text-white/90" : "text-[#475569]"
                }`}
              >
                {englishSubtitle}
              </p>
            )}
            {missingVoiceNote && (
              <p className="type-meta mt-1 rounded-xl bg-cream px-2.5 py-1 font-semibold text-indigo">
                {missingVoiceNote}
              </p>
            )}
          </div>

          {/* Optional screenshot upload inside "What do you see?" step */}
          {showScreenshotOption && (
            <div className="my-1.5 space-y-1.5 rounded-2xl border border-teal bg-cream p-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Choose screenshot image"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isReadingScreenshot}
                onClick={() => fileInputRef.current?.click()}
                className="type-chip inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-3 py-2 font-extrabold text-[#062B27] disabled:opacity-60"
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span>
                  {isReadingScreenshot
                    ? "Reading screenshot..."
                    : "Share a screenshot"}
                </span>
              </button>
              <p className="type-meta font-medium text-[#1A1F36]">
                Your screenshot is only used to find your step and is not saved.
              </p>
              {(localError || screenshotError) && (
                <p className="type-meta font-bold text-indigo">
                  {localError || screenshotError}
                </p>
              )}
            </div>
          )}

          {/* Compact single action row: Mic + Repeat / Pause / Help (all >=56px tall) */}
          {showTextFallback ? (
            <div className="mt-2 space-y-2">
              <TextFallbackBar
                inputId="sheet-text-fallback"
                onSubmitText={onSubmitText}
                onDone={onDone}
                onRepeat={onRepeat}
                onHelp={onHelp}
              />
            </div>
          ) : (
            <div className="mt-2 grid grid-cols-4 items-center gap-2">
              <motion.button
                type="button"
                onClick={onMicTap}
                aria-label={
                  isListening ? "Listening, tap to stop" : "Tap to speak"
                }
                animate={
                  isListening
                    ? {
                        scale: [1, 1.06, 1],
                        boxShadow: [
                          "0 0 0 0 rgba(14, 159, 142, 0.55)",
                          "0 0 0 12px rgba(14, 159, 142, 0)",
                        ],
                      }
                    : { scale: 1, boxShadow: "0 4px 12px rgba(0, 0, 0, 0.14)" }
                }
                transition={
                  isListening
                    ? { duration: 1.1, repeat: Infinity }
                    : { duration: 0.2 }
                }
                className={`inline-flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-white px-2 py-1.5 font-extrabold shadow-md ${
                  isListening
                    ? "bg-teal text-[#062B27]"
                    : "bg-indigo text-white"
                }`}
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
                <span className="text-[14px] leading-tight">
                  {isListening ? "Stop" : "Speak"}
                </span>
              </motion.button>

              <button
                type="button"
                onClick={onRepeat}
                className="inline-flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#E5DAC5] bg-cream px-2 py-1.5 text-[15px] font-bold text-[#1A1F36]"
              >
                <RotateCcw className="h-5 w-5 text-indigo" aria-hidden="true" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                onClick={onPause}
                className="inline-flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl border border-teal bg-teal/20 px-2 py-1.5 text-[15px] font-bold text-[#062B27]"
              >
                <Pause className="h-5 w-5" aria-hidden="true" />
                <span>Pause</span>
              </button>

              <button
                type="button"
                onClick={onHelp}
                className="inline-flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl bg-saffron px-2 py-1.5 text-[15px] font-extrabold text-[#1A1F36]"
              >
                <HelpCircle className="h-5 w-5" aria-hidden="true" />
                <span>Help</span>
              </button>
            </div>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
}
