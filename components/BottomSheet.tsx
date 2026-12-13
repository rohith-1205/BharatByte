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
  Square,
  Volume2,
  Lightbulb,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye } from "lucide-react";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import type { TurnProof } from "@/components/TranscriptPanel";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import type { EngineMode } from "@/lib/engine";
import { MESSAGES } from "@/lib/messages";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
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
  targetWord?: string | null;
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
  usingBrowserVoice?: boolean;
  voiceGuidanceEnabled?: boolean;
  voiceGuidanceActive?: boolean;
  voiceWindowActive?: boolean;
  welcomeBackVisible?: boolean;
  micDenied?: boolean;
  proofMode?: boolean;
  lastTurnProof?: TurnProof | null;
  showGuideChips?: boolean;
  showLanguageButtons?: boolean;
  onSelectLanguage?: (lang: Lang) => void;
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
  onStartVoiceGuidance?: () => void;
  onStopListening?: () => void;
  onWelcomeBackTap?: () => void;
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
  targetWord = null,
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
  usingBrowserVoice = false,
  voiceGuidanceEnabled = false,
  voiceGuidanceActive = false,
  voiceWindowActive = false,
  welcomeBackVisible = false,
  micDenied = false,
  proofMode = false,
  lastTurnProof = null,
  showGuideChips = false,
  showLanguageButtons = false,
  onSelectLanguage,
  teachRequestText = null,
  contacts = [],
  familyBadge = null,
  isReadingScreenshot = false,
  screenshotError = null,
  onShareScreenshot,
  onCollapse,
  onMicTap,
  onStartVoiceGuidance,
  onStopListening,
  onWelcomeBackTap,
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

  const inGuide = mode !== "idle" && mode !== "safety" && totalSteps > 0;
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
          transition={{ duration: MOTION_TIMINGS.sheetSlideSec, ease: EASE_OUT }}
          className={`absolute inset-x-0 bottom-0 z-30 space-y-2 overflow-y-auto overscroll-contain rounded-t-card border-t-4 px-4 py-3 shadow-soft ${showGuideChips
            ? "max-h-[78%]"
            : showTextFallback ||
              showScreenshotOption ||
              Boolean(pendingConfirm) ||
              editingHeard
              ? "max-h-[72%]"
              : hasCaptionArea
                ? "max-h-[64%]"
                : "max-h-[58%]"
            } ${isSafety
              ? "border-danger-ink bg-danger text-white"
              : "border-primary bg-white text-ink"
            }`}
        >
          {/* Compact header row: status/step badge + optional switch task + hide button */}
          <div className="flex items-start justify-between gap-2 pb-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span
                className={`type-chip rounded-full px-3 py-0.5 font-bold ${isSafety
                  ? "bg-white text-danger-ink"
                  : "bg-primary-soft text-primary"
                  }`}
              >
                {progressLabel}
              </span>
              {usingBrowserVoice && !isSafety && (
                <span className="inline-flex items-center rounded-full bg-page px-2.5 py-0.5 text-[13px] font-bold text-primary">
                  {MESSAGES.basicVoiceBadge[lang]}
                </span>
              )}
              {familyBadge && !isSafety && (
                <span className="inline-flex items-center rounded-full bg-success/20 px-2.5 py-0.5 text-[13px] font-bold text-success-ink">
                  {familyBadge}
                </span>
              )}
              {showSwitchTask && (
                <button
                  type="button"
                  onClick={onResetTask}
                  aria-label="Back to all apps"
                  className="type-meta inline-flex min-h-[36px] items-center rounded-full border border-line bg-page px-2.5 py-0.5 font-bold text-primary"
                >
                  All apps
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse voice helper"
              className={`type-chip inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-3 py-1 font-bold ${isSafety ? "bg-white/20 text-white" : "bg-page text-primary"
                }`}
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
              <span>Hide</span>
            </button>
          </div>

          {/* Current instruction (>= 24px) + smaller English subtitle */}
          <div className="py-0.5">
            {isSafety && (
              <div role="alert" className="type-chip mb-1 flex items-center gap-2 font-bold">
                <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Safety Warning</span>
              </div>
            )}
            <p className="type-instruction break-words leading-snug">{instructionText}</p>
            {inGuide && totalSteps > 0 && (
              <div aria-hidden="true" className="mt-2 flex w-full gap-[6px]">
                {Array.from({ length: totalSteps }).map((_, idx) => {
                  const isDone = idx < stepIndex;
                  const isCurrent = idx === stepIndex;
                  return (
                    <div
                      key={idx}
                      className={`h-2 flex-1 overflow-hidden rounded-full ${isDone ? "bg-primary" : "bg-line"
                        }`}
                    >
                      {isCurrent && (
                        <motion.span
                          key={stepIndex}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{
                            duration: MOTION_TIMINGS.stepFillSec,
                            ease: EASE_OUT,
                          }}
                          className="block h-full w-full origin-left rounded-full bg-primary"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {inGuide && targetWord && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border-2 border-accent bg-surface px-3 py-0.5 text-[calc(15px*var(--text-scale))] font-bold text-ink">
                  <Eye className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="text-muted">{MESSAGES.lookForThisLabel[lang]}:</span>
                  <span>{targetWord}</span>
                </span>
              </div>
            )}
            {mode === "idle" && !showGuideChips && !isSafety && (
              <p className="type-meta mt-0.5 font-medium text-muted">
                Ask for step-by-step phone help in your language, or say
                &quot;help&quot; anytime.
              </p>
            )}
            {showEnglishSub && (
              <p
                className={`type-meta mt-0.5 font-medium ${isSafety ? "text-white/90" : "text-muted"
                  }`}
              >
                {englishSubtitle}
              </p>
            )}
            {showLanguageButtons && onSelectLanguage && !isSafety && (
              <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Choose language">
                <button
                  type="button"
                  onClick={() => onSelectLanguage("en")}
                  aria-label="English"
                  className="inline-flex min-h-[60px] items-center justify-center rounded-control border border-primary bg-surface px-2 py-2 text-[16px] font-bold text-primary"
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLanguage("ta")}
                  aria-label="Tamil"
                  className="inline-flex min-h-[60px] items-center justify-center rounded-control border border-primary bg-surface px-2 py-2 text-[16px] font-bold text-primary"
                >
                  தமிழ்
                </button>
                <button
                  type="button"
                  onClick={() => onSelectLanguage("hi")}
                  aria-label="Hindi"
                  className="inline-flex min-h-[60px] items-center justify-center rounded-control border border-primary bg-surface px-2 py-2 text-[16px] font-bold text-primary"
                >
                  हिंदी
                </button>
              </div>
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
              <p className="type-meta mt-1 rounded-control bg-page px-2.5 py-1 font-medium text-primary">
                {missingVoiceNote}
              </p>
            )}
            {proofMode && lastTurnProof && !isSafety && (
              <p
                data-testid="proof-mode-chip"
                className="mt-1 inline-block rounded-control border border-line bg-page px-2.5 py-1 font-mono text-[13px] font-bold text-primary"
              >
                {`route: ${lastTurnProof.route} | lang: ${lastTurnProof.langSource} | stt: ${lastTurnProof.sttSource} | ${lastTurnProof.latencyMs}ms`}
              </p>
            )}
          </div>

          {/* On-device screenshot helper available on every guide step */}
          {showScreenshotOption && (
            <div className="my-2 space-y-2 rounded-control border border-success bg-page p-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label={MESSAGES.screenPagePickAria[lang]}
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                disabled={isReadingScreenshot}
                onClick={() => fileInputRef.current?.click()}
                aria-label={MESSAGES.showMyScreenAria[lang]}
                className="type-chip inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-3 py-2 font-bold text-white disabled:opacity-60 hover:bg-primary-hover"
              >
                <Camera className="h-5 w-5" aria-hidden="true" />
                <span>
                  {isReadingScreenshot
                    ? MESSAGES.readingYourScreen[lang]
                    : MESSAGES.screenPageTitle[lang]}
                </span>
              </button>
              <p className="type-meta font-medium text-ink">
                Stays on your phone. Numbers like OTPs are blacked out first.
              </p>
              {(localError || screenshotError) && (
                <p className="type-meta font-bold text-primary">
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
                lang={lang}
                onSubmitText={onSubmitText}
                onDone={onDone}
                onRepeat={onRepeat}
                onHelp={onHelp}
              />
            </div>
          ) : (
            <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(82px,1fr))] items-stretch gap-2">
              <motion.button
                type="button"
                onClick={onMicTap}
                aria-label={
                  isListening
                    ? MESSAGES.listeningTapToStop[lang]
                    : MESSAGES.tapToSpeakBtn[lang]
                }
                className={`inline-flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-control border border-white px-2 py-1.5 font-bold shadow-soft ${isListening
                  ? "bb-stop-listening"
                  : "bg-primary text-white"
                  }`}
              >
                {isListening ? (
                  <Square className="h-5 w-5 shrink-0 fill-current" aria-hidden="true" />
                ) : (
                  <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                )}
                <span className="text-[14px] leading-tight">
                  {isListening ? "Stop" : "Speak"}
                </span>
              </motion.button>

              <button
                type="button"
                aria-label={MESSAGES.repeatBtn[lang]}
                onClick={onRepeat}
                className="inline-flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-control border border-line bg-page px-2 py-1.5 text-[15px] font-bold leading-tight text-ink"
              >
                <RotateCcw className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                <span>{MESSAGES.repeatBtn[lang]}</span>
              </button>

              <button
                type="button"
                aria-label={MESSAGES.pauseBtn[lang]}
                onClick={onPause}
                className="inline-flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-control border border-success bg-success/20 px-2 py-1.5 text-[15px] font-bold leading-tight text-success-ink"
              >
                <Pause className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.pauseBtn[lang]}</span>
              </button>

              <button
                type="button"
                aria-label={MESSAGES.helpBtn[lang]}
                onClick={onHelp}
                className="inline-flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-control border border-warning/40 bg-warning-soft px-2 py-1.5 text-[16px] font-bold leading-tight text-warning-ink"
              >
                <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.helpBtn[lang]}</span>
              </button>
            </div>
          )}

          {welcomeBackVisible && voiceGuidanceActive && onWelcomeBackTap && (
            <div className="mt-2">
              <button
                type="button"
                onClick={onWelcomeBackTap}
                aria-label={MESSAGES.welcomeBackTapToTalk[lang]}
                className="flex min-h-[64px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[18px] font-bold text-white shadow-soft"
              >
                <Mic className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.welcomeBackTapToTalk[lang]}</span>
              </button>
            </div>
          )}

          {voiceGuidanceEnabled &&
            (mode === "guiding" || mode === "awaiting_screen") &&
            !voiceGuidanceActive &&
            !welcomeBackVisible &&
            !showTextFallback &&
            !micDenied &&
            onStartVoiceGuidance && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={onStartVoiceGuidance}
                  aria-label={MESSAGES.startVoiceGuidanceBtn[lang]}
                  className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-primary bg-page px-3 py-2 text-[17px] font-bold text-primary"
                >
                  <Volume2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.startVoiceGuidanceBtn[lang]}</span>
                </button>
              </div>
            )}

          {mode === "guiding" && onSimplify && !showTextFallback && (
            <div className="mt-2">
              <button
                type="button"
                onClick={onSimplify}
                aria-label={MESSAGES.simplerBtn[lang]}
                className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-line bg-page px-3 py-1.5 text-[16px] font-bold text-primary"
              >
                <Lightbulb className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.simplerBtn[lang]}</span>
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
              <div
                data-testid="listening-window"
                className="bb-kolam-dots relative space-y-2 overflow-hidden rounded-control border border-white/15 bg-primary p-3 text-white shadow-soft"
              >
                {/* Keep status text on a wide block so words never wrap vertically beside Stop. */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-[180px] flex-1 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="relative flex h-9 w-9 shrink-0 items-center justify-center"
                    >
                      <span className="bb-listen-ring-1 absolute inset-0 rounded-full border-2 border-accent" />
                      <span className="bb-listen-ring-2 absolute inset-0 rounded-full border-2 border-accent" />
                      <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-accent text-ink">
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[calc(20px*var(--text-scale))] font-bold leading-snug text-white">
                        {interimCaption ||
                          listenNotice ||
                          (listeningMode === "sarvam"
                            ? "Listening... speak now"
                            : MESSAGES.listeningShort[lang])}
                      </p>
                      {voiceWindowActive && (
                        <p className="text-[14px] font-medium text-page/90">
                          {MESSAGES.voiceWindowHint[lang]}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onStopListening ?? onMicTap}
                    aria-label={MESSAGES.stopListeningBtn[lang]}
                    className="bb-stop-listening inline-flex min-h-14 flex-1 items-center justify-center gap-1 rounded-control border px-3 py-1.5 text-[16px] font-bold shadow-soft transition-[colors,transform] duration-100 ease-out active:scale-[0.98] motion-reduce:transform-none sm:min-w-[96px] sm:flex-none"
                  >
                    <Square className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                    <span>{MESSAGES.stopListeningBtn[lang]}</span>
                  </button>
                </div>
                {!interimCaption && (
                  <div
                    aria-label={MESSAGES.micSoundLevelAria[lang]}
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(audioLevel * 100)}
                    className="h-2 w-full overflow-hidden rounded-full bg-white/20"
                  >
                    <div
                      className="h-full rounded-full bg-accent transition-colors duration-100"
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
                className="space-y-2 rounded-control border border-primary/30 bg-page p-3 text-ink"
              >
                <label htmlFor="caption-edit-input" className="sr-only">
                  Edit heard text
                </label>
                <input
                  id="caption-edit-input"
                  type="text"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  className="type-body min-h-[60px] w-full min-w-0 rounded-control border border-primary/30 bg-surface px-3 text-ink"
                />
                <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-2">
                  <button
                    type="submit"
                    aria-label={MESSAGES.sendEditedAria[lang]}
                    className="type-chip inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control bg-primary px-3 py-2 font-bold text-white"
                  >
                    <Send className="h-5 w-5" aria-hidden="true" />
                    <span>{MESSAGES.sendBtn[lang]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingHeard(false)}
                    aria-label={MESSAGES.cancelEditAria[lang]}
                    className="type-chip inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-line bg-surface px-3 py-2 font-bold text-ink"
                  >
                    <X className="h-5 w-5" aria-hidden="true" />
                    <span>{MESSAGES.cancelBtn[lang]}</span>
                  </button>
                </div>
              </form>
            )}

            {!isListening && !editingHeard && pendingConfirm && (
              <div className="space-y-2 rounded-control border border-line bg-page p-3 text-ink">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[calc(22px*var(--text-scale))] font-bold leading-snug text-ink">
                    Did you say: &apos;{pendingConfirm.text}&apos;?
                  </p>
                  <span className="type-meta rounded-full border border-line bg-surface px-2.5 py-0.5 font-bold text-primary">
                    {LANG_DISPLAY[activeCaptionLang]}
                  </span>
                </div>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(98px,1fr))] gap-2">
                  <button
                    type="button"
                    onClick={onConfirmPending}
                    aria-label={MESSAGES.yesBtn[lang]}
                    className="type-chip inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control bg-primary px-3 py-2 font-bold text-white hover:bg-primary-hover"
                  >
                    <Check className="h-5 w-5" aria-hidden="true" />
                    <span>{MESSAGES.yesBtn[lang]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onRetryListen}
                    aria-label={MESSAGES.sayAgainBtn[lang]}
                    className="type-chip inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-primary bg-surface px-3 py-2 font-bold text-primary"
                  >
                    <RotateCcw className="h-5 w-5" aria-hidden="true" />
                    <span>{MESSAGES.sayAgainBtn[lang]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditing(pendingConfirm.text)}
                    aria-label={MESSAGES.editHeardAria[lang]}
                    className="type-chip inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-line bg-surface px-3 py-2 font-bold text-ink"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>{MESSAGES.editBtn[lang]}</span>
                  </button>
                </div>
              </div>
            )}

            {!isListening &&
              !editingHeard &&
              !pendingConfirm &&
              listenNotice && (
                <div className="rounded-control border border-line bg-page px-3 py-2 text-ink">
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-page px-3 py-2 text-ink">
                  <p className="min-w-0 flex-1 text-[calc(22px*var(--text-scale))] font-bold leading-snug">
                    Heard: {lastHeardText}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="type-meta rounded-full border border-line bg-surface px-2.5 py-0.5 font-bold text-primary">
                      {LANG_DISPLAY[activeCaptionLang]}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditing(lastHeardText)}
                      aria-label={MESSAGES.editHeardAria[lang]}
                      className="type-chip inline-flex min-h-[48px] items-center gap-1 rounded-control border border-primary/30 bg-surface px-3 py-1 font-bold text-primary"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      <span>{MESSAGES.editBtn[lang]}</span>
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
