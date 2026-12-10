/**
 * Compact Voice helper BottomSheet (~40% of phone height by default) sitting over
 * the bottom edge of the simulated phone so the highlighted target button above
 * stays clearly visible. Includes aria-live="polite" voice captions (interim, audio
 * level meter, final "Heard: ..." + "Edit", language badge, and 0.5-0.75 confirmation).
 */
"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  HelpCircle,
  Mic,
  Pause,
  Pencil,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import type { EngineMode } from "@/lib/engine";
import { redact } from "@/lib/redact";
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
  listeningMode?: "sarvam" | "browser";
  listenNotice?: string | null;
  interimCaption?: string;
  lastHeardText?: string | null;
  heardLang?: Lang | null;
  audioLevel?: number;
  pendingConfirm?: {
    text: string;
    confidence: number;
    detectedLang: Lang | null;
  } | null;
  showTextFallback: boolean;
  missingVoiceNote: string | null;
  showGuideChips?: boolean;
  /** Unknown-task request text for "Ask my family to teach me" (paired phones only). */
  teachRequestText?: string | null;
  contacts?: readonly FamilyContactView[];
  visionAvailable?: boolean;
  familyBadge?: string | null;
  isReadingScreenshot?: boolean;
  screenshotError?: string | null;
  onShareScreenshot?: (file: File) => void;
  onCollapse: () => void;
  onMicTap: () => void;
  onDone: () => void;
  onRepeat: () => void;
  onSimplify?: () => void;
  onPause: () => void;
  onHelp: () => void;
  onResetTask?: () => void;
  onSelectGuide?: (guideId: string) => void;
  onTellFamily?: () => void;
  onSubmitText: (text: string) => void;
  onConfirmPending?: () => void;
  onRetryListen?: () => void;
  onEditSubmit?: (editedText: string) => void;
}

const LANG_DISPLAY: Record<Lang, string> = {
  en: "English",
  ta: "Tamil",
  hi: "Hindi",
};

export function BottomSheet({
  isOpen,
  mode,
  lang,
  stepIndex,
  totalSteps,
  instructionText,
  englishSubtitle = null,
  isListening,
  listeningMode = "browser",
  listenNotice = null,
  interimCaption = "",
  lastHeardText = null,
  heardLang = null,
  audioLevel = 0,
  pendingConfirm = null,
  showTextFallback,
  missingVoiceNote,
  showGuideChips = false,
  teachRequestText = null,
  contacts = [],
  familyBadge = null,
  isReadingScreenshot = false,
  screenshotError = null,
  onShareScreenshot,
  onCollapse,
  onMicTap,
  onDone,
  onRepeat,
  onSimplify,
  onPause,
  onHelp,
  onResetTask,
  onSelectGuide,
  onTellFamily,
  onSubmitText,
  onConfirmPending,
  onRetryListen,
  onEditSubmit,
}: BottomSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [editingHeard, setEditingHeard] = useState(false);
  const [editDraft, setEditDraft] = useState("");

  const isSafety = mode === "safety";
  const showScreenshotOption =
    (mode === "guiding" || mode === "awaiting_screen") &&
    totalSteps > 0 &&
    Boolean(onShareScreenshot);
  const showEnglishSub =
    Boolean(englishSubtitle) &&
    lang !== "en" &&
    englishSubtitle !== instructionText;
  const progressLabel =
    mode === "idle" || totalSteps <= 0
      ? "Voice Helper"
      : mode === "done"
        ? `Step ${totalSteps} of ${totalSteps}`
        : `Step ${Math.min(stepIndex + 1, totalSteps)} of ${totalSteps}`;
  const showSwitchTask =
    Boolean(onResetTask) && totalSteps > 0 && mode !== "idle" && !isSafety;

  const activeCaptionLang: Lang =
    pendingConfirm?.detectedLang ?? heardLang ?? lang;

  const hasCaptionArea =
    isListening ||
    Boolean(listenNotice) ||
    Boolean(pendingConfirm) ||
    editingHeard ||
    Boolean(lastHeardText);

  function startEditing(initialText: string) {
    setEditDraft(redact(initialText));
    setEditingHeard(true);
  }

  function handleEditFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const safeEdited = redact(editDraft).trim();
    if (!safeEdited) return;
    setEditingHeard(false);
    if (onEditSubmit) {
      onEditSubmit(safeEdited);
    } else {
      onSubmitText(safeEdited);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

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
          className={`absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-y-auto rounded-t-3xl border-t-4 px-4 py-3 shadow-2xl ${showGuideChips
            ? "max-h-[76%]"
            : showTextFallback ||
              showScreenshotOption ||
              Boolean(pendingConfirm) ||
              editingHeard
              ? "max-h-[68%]"
              : hasCaptionArea
                ? "max-h-[60%]"
                : "max-h-[54%]"
            } ${isSafety
              ? "border-[#9E1629] bg-rose text-white"
              : "border-indigo bg-white text-[#1A1F36]"
            }`}
        >
          {/* Compact header row: status/step badge + optional switch task + hide button */}
          <div className="flex items-center justify-between gap-2 pb-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`type-chip rounded-full px-3 py-0.5 font-extrabold ${isSafety
                  ? "bg-white text-[#9E1629]"
                  : "bg-saffron text-[#1A1F36]"
                  }`}
              >
                {progressLabel}
              </span>
              {familyBadge && !isSafety && (
                <span className="inline-flex items-center rounded-full bg-teal/20 px-2.5 py-0.5 text-[13px] font-extrabold text-[#065E53]">
                  {familyBadge}
                </span>
              )}
              {showSwitchTask && (
                <button
                  type="button"
                  onClick={onResetTask}
                  aria-label="Back to all apps"
                  className="type-meta inline-flex min-h-[36px] items-center rounded-full border border-[#E5DAC5] bg-cream px-2.5 py-0.5 font-bold text-indigo"
                >
                  All apps
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse voice helper"
              className={`type-chip inline-flex min-h-[44px] items-center gap-1 rounded-full px-3 py-1 font-bold ${isSafety ? "bg-white/20 text-white" : "bg-cream text-indigo"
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
            <p className="type-instruction break-words leading-snug">{instructionText}</p>
            {mode === "idle" && !showGuideChips && !isSafety && (
              <p className="type-meta mt-0.5 font-semibold text-[#475569]">
                Ask for step-by-step phone help in your language, or say
                &quot;help&quot; anytime.
              </p>
            )}
            {showEnglishSub && (
              <p
                className={`type-meta mt-0.5 font-medium ${isSafety ? "text-white/90" : "text-[#475569]"
                  }`}
              >
                {englishSubtitle}
              </p>
            )}
            {mode === "idle" &&
              showGuideChips &&
              onSelectGuide &&
              onTellFamily && (
                <AvailableGuideChips
                  lang={lang}
                  onSelectGuide={onSelectGuide}
                  onTellFamily={onTellFamily}
                  teachRequestText={teachRequestText}
                  contacts={contacts}
                />
              )}
            {missingVoiceNote && (
              <p className="type-meta mt-1 rounded-xl bg-cream px-2.5 py-1 font-semibold text-indigo">
                {missingVoiceNote}
              </p>
            )}
          </div>

          {/* On-device screenshot helper available on every guide step */}
          {showScreenshotOption && (
            <div className="my-1.5 space-y-1.5 rounded-2xl border border-teal bg-cream p-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Choose screenshot image"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isReadingScreenshot}
                onClick={() => fileInputRef.current?.click()}
                aria-label="Show my screen"
                className="type-chip inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-3 py-2 font-extrabold text-[#062B27] disabled:opacity-60"
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span>
                  {isReadingScreenshot
                    ? "Reading your screen..."
                    : "Show my screen"}
                </span>
              </button>
              <p className="type-meta font-medium text-[#1A1F36]">
                Stays on your phone. Numbers like OTPs are blacked out first.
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
                className={`inline-flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-white px-2 py-1.5 font-extrabold shadow-md ${isListening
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

          {mode === "guiding" && onSimplify && !showTextFallback && (
            <div className="mt-2">
              <button
                type="button"
                onClick={onSimplify}
                aria-label="Say it simpler"
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[#E5DAC5] bg-cream px-3 py-1.5 text-[16px] font-extrabold text-indigo"
              >
                <Sparkles className="h-5 w-5 shrink-0 text-[#F28C28]" aria-hidden="true" />
                <span>Say it simpler</span>
              </button>
            </div>
          )}

          {/* Live voice caption & low-confidence confirm / Edit bar under the mic */}
          <div
            aria-live="polite"
            aria-label="Live voice caption"
            className={hasCaptionArea ? "mt-2" : "sr-only"}
          >
            {isListening && (
              <div className="space-y-1.5 rounded-2xl border border-[#E5DAC5] bg-cream p-3 text-[#1A1F36]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[calc(22px*var(--text-scale))] font-bold leading-snug text-[#475569]">
                    {interimCaption ||
                      listenNotice ||
                      (listeningMode === "sarvam"
                        ? "Listening... speak now"
                        : "Listening...")}
                  </p>
                  <span className="type-meta shrink-0 rounded-full border border-[#E5DAC5] bg-white px-2.5 py-0.5 font-bold text-indigo">
                    {LANG_DISPLAY[lang]}
                  </span>
                </div>
                {!interimCaption && (
                  <div
                    aria-label="Microphone sound level"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(audioLevel * 100)}
                    className="h-2.5 w-full overflow-hidden rounded-full bg-white"
                  >
                    <div
                      className="h-full rounded-full bg-teal transition-all duration-100"
                      style={{
                        width: `${Math.round(Math.max(10, audioLevel * 100))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {!isListening && editingHeard && (
              <form
                onSubmit={handleEditFormSubmit}
                className="space-y-2 rounded-2xl border border-indigo/30 bg-cream p-3 text-[#1A1F36]"
              >
                <label htmlFor="caption-edit-input" className="sr-only">
                  Edit heard text
                </label>
                <input
                  id="caption-edit-input"
                  type="text"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  className="type-body min-h-[56px] w-full rounded-2xl border border-indigo/30 bg-white px-3 text-[#1A1F36]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="submit"
                    aria-label="Send edited text"
                    className="type-chip inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl bg-indigo px-3 py-2 font-extrabold text-white"
                  >
                    <Send className="h-5 w-5" aria-hidden="true" />
                    <span>Send</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingHeard(false)}
                    aria-label="Cancel edit"
                    className="type-chip inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-[#E5DAC5] bg-white px-3 py-2 font-bold text-[#1A1F36]"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </form>
            )}

            {!isListening && !editingHeard && pendingConfirm && (
              <div className="space-y-2 rounded-2xl border border-saffron bg-cream p-3 text-[#1A1F36]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[calc(22px*var(--text-scale))] font-extrabold leading-snug text-[#1A1F36]">
                    Did you say: &apos;{pendingConfirm.text}&apos;?
                  </p>
                  <span className="type-meta rounded-full border border-[#E5DAC5] bg-white px-2.5 py-0.5 font-bold text-indigo">
                    {LANG_DISPLAY[activeCaptionLang]}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={onConfirmPending}
                    aria-label="Yes"
                    className="type-chip inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl bg-teal px-3 py-2 font-extrabold text-[#062B27]"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    <span>Yes</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRetryListen}
                    aria-label="Say again"
                    className="type-chip inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-indigo bg-white px-3 py-2 font-bold text-indigo"
                  >
                    <RotateCcw className="h-5 w-5" aria-hidden="true" />
                    <span>Say again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditing(pendingConfirm.text)}
                    aria-label="Edit heard text"
                    className="type-chip inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-[#E5DAC5] bg-white px-3 py-2 font-bold text-[#1A1F36]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>
            )}

            {!isListening &&
              !editingHeard &&
              !pendingConfirm &&
              listenNotice && (
                <div className="rounded-2xl border border-saffron bg-cream px-3 py-2 text-[#1A1F36]">
                  <p className="text-[calc(22px*var(--text-scale))] font-bold leading-snug">
                    {listenNotice}
                  </p>
                </div>
              )}

            {!isListening &&
              !editingHeard &&
              !pendingConfirm &&
              !listenNotice &&
              lastHeardText && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DAC5] bg-cream px-3 py-2 text-[#1A1F36]">
                  <p className="text-[calc(22px*var(--text-scale))] font-bold leading-snug">
                    Heard: {lastHeardText}
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="type-meta rounded-full border border-[#E5DAC5] bg-white px-2.5 py-0.5 font-bold text-indigo">
                      {LANG_DISPLAY[activeCaptionLang]}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditing(lastHeardText)}
                      aria-label="Edit heard text"
                      className="type-chip inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-indigo/30 bg-white px-3 py-1 font-bold text-indigo"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>
                </div>
              )}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
