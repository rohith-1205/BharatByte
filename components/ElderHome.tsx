/**
 * Elder home shown at "/": the "Connected to <family>" badge when paired, one very
 * large mic, the conversation (instruction, English subtitle, Repeat / Done / Back / Help)
 * and three quick help buttons. Safety, family hand-off and success cards appear inline.
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Camera,
  Check,
  Eye,
  HelpCircle,
  Link2,
  Mic,
  MicOff,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";
import { CallConfirmCard } from "@/components/CallConfirmCard";
import { FamilyHandoff, type HandoffSituation } from "@/components/FamilyHandoff";
import { SafetyCard } from "@/components/SafetyCard";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import type { EngineMode } from "@/lib/engine";
import { MESSAGES } from "@/lib/messages";
import { redact } from "@/lib/redact";
import type { SafetyReason } from "@/lib/safety";
import type { Lang } from "@/lib/types";

interface ElderHomeProps {
  lang: Lang;
  connectedFamilyName: string | null;
  mode: EngineMode;
  stepIndex: number;
  totalSteps: number;
  instructionText: string;
  englishSubtitle?: string | null;
  isListening: boolean;
  listeningMode: "sarvam" | "browser";
  listenNotice: string | null;
  interimCaption: string;
  lastHeardText: string | null;
  audioLevel: number;
  pendingConfirm: {
    text: string;
    confidence: number;
    detectedLang: Lang | null;
  } | null;
  showTextFallback: boolean;
  missingVoiceNote: string | null;
  speechSupported: boolean;
  micDenied: boolean;
  showGuideChips: boolean;
  /** Unknown-task request text for "Ask my family to teach me" (paired phones only). */
  teachRequestText?: string | null;
  safetyReason: SafetyReason | null;
  scamFlagged: boolean;
  paired: boolean;
  disconnectedNotice?: boolean;
  familyBadge?: string | null;
  contacts?: readonly FamilyContactView[];
  pendingCallTarget?: FamilyContactView | null;
  onDismissCallConfirm?: () => void;
  onOpenMyFamily?: () => void;
  activeAppName: string;
  stepName: string;
  completionMessage?: string;
  completionActionLabel?: string;
  guideId: string | null;
  stepId: string | null;
  contactName: string;
  contactPhone: string;
  contactConsent: boolean;
  onMicTap: () => void;
  onDone: () => void;
  onBack?: () => void;
  onRepeat: () => void;
  onSimplify?: () => void;
  onTellWhatYouSee?: () => void;
  onHelp: () => void;
  onSubmitText: (text: string) => void;
  onConfirmPending: () => void;
  onRetryListen: () => void;
  onEditSubmit: (editedText: string) => void;
  onSelectGuide: (guideId: string) => void;
  onTellFamily: () => void;
  onShowMyScreen: () => void;
  onWhatCanYouHelpWith: () => void;
  onContinueFromCard: () => void;
  onFallbackToHandoff: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
}

export function ElderHome({
  lang,
  connectedFamilyName,
  mode,
  stepIndex,
  totalSteps,
  instructionText,
  englishSubtitle = null,
  isListening,
  listeningMode,
  listenNotice,
  interimCaption,
  lastHeardText,
  audioLevel,
  pendingConfirm,
  showTextFallback,
  missingVoiceNote,
  speechSupported,
  micDenied,
  showGuideChips,
  teachRequestText = null,
  safetyReason,
  scamFlagged,
  paired,
  disconnectedNotice = false,
  familyBadge = null,
  contacts = [],
  pendingCallTarget = null,
  onDismissCallConfirm,
  onOpenMyFamily,
  activeAppName,
  stepName,
  completionMessage,
  completionActionLabel,
  guideId,
  stepId,
  contactName,
  contactPhone,
  contactConsent,
  onMicTap,
  onDone,
  onBack,
  onRepeat,
  onSimplify,
  onTellWhatYouSee,
  onHelp,
  onSubmitText,
  onConfirmPending,
  onRetryListen,
  onEditSubmit,
  onSelectGuide,
  onTellFamily,
  onShowMyScreen,
  onWhatCanYouHelpWith,
  onContinueFromCard,
  onFallbackToHandoff,
  onOpenSettings,
  onRestart,
}: ElderHomeProps) {
  const [editingHeard, setEditingHeard] = useState(false);
  const [editDraft, setEditDraft] = useState("");

  const showEnglishSub =
    Boolean(englishSubtitle) &&
    lang !== "en" &&
    englishSubtitle !== instructionText;
  const progressLabel =
    mode === "idle" || totalSteps <= 0
      ? "Voice Helper"
      : `Step ${Math.min(stepIndex + 1, totalSteps)} of ${totalSteps}`;
  const showBackButton =
    Boolean(onBack) &&
    totalSteps > 0 &&
    (mode === "guiding" || mode === "awaiting_screen");
  const handoffSituation: HandoffSituation = scamFlagged ? "scam" : "stuck";

  function startEditing(initialText: string) {
    setEditDraft(redact(initialText));
    setEditingHeard(true);
  }

  function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    const safeEdited = redact(editDraft).trim();
    if (!safeEdited) return;
    setEditingHeard(false);
    onEditSubmit(safeEdited);
  }

  return (
    <div
      aria-label="Elder home"
      className="w-full space-y-6"
    >
      {/* Family connection status badge + My family / Connect */}
      {paired && connectedFamilyName ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border-2 border-teal/50 bg-teal/15 px-5 py-2 text-[18px] font-extrabold text-[#065E53]">
            <Link2 className="h-5 w-5" aria-hidden="true" />
            <span>Connected to {connectedFamilyName}</span>
          </span>
          {onOpenMyFamily && (
            <button
              type="button"
              onClick={onOpenMyFamily}
              aria-label={MESSAGES.myFamilyTitle[lang]}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full border-2 border-indigo bg-white px-4 py-1.5 text-[17px] font-extrabold text-indigo shadow-sm hover:bg-cream"
            >
              <Users className="h-5 w-5" aria-hidden="true" />
              <span>{MESSAGES.myFamilyTitle[lang]}</span>
            </button>
          )}
        </div>
      ) : (
        <section
          aria-label={MESSAGES.notConnectedTitle[lang]}
          className="flex flex-col gap-3 rounded-3xl border-2 border-indigo/20 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex rounded-full bg-[#E2E8F0] px-3 py-0.5 text-[14px] font-extrabold text-[#334155]">
                {MESSAGES.notConnectedStatusPill[lang]}
              </span>
              <p className="text-[20px] font-extrabold text-[#1A1F36]">
                {MESSAGES.notConnectedTitle[lang]}
              </p>
            </div>
            <p className="text-[18px] font-medium text-[#3B4256]">
              {disconnectedNotice
                ? MESSAGES.noLongerConnectedSpoken[lang]
                : MESSAGES.notConnectedBody[lang]}
            </p>
          </div>

          <Link
            href="/connect"
            aria-label={MESSAGES.connectBtn[lang]}
            className="inline-flex min-h-[60px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-indigo px-6 py-3 text-[20px] font-extrabold text-white shadow-sm transition hover:brightness-110"
          >
            <Link2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.connectBtn[lang]}</span>
          </Link>
        </section>
      )}

      {pendingCallTarget && onDismissCallConfirm && (
        <CallConfirmCard
          lang={lang}
          contact={pendingCallTarget}
          onCancel={onDismissCallConfirm}
        />
      )}

      {/* Very large primary microphone button */}
      <section className="bb-card flex flex-col items-center gap-4 border-2 border-indigo/20 bg-white p-6 text-center">
        <motion.button
          type="button"
          onClick={onMicTap}
          aria-label={isListening ? "Listening, tap to stop" : "Tap to speak"}
          animate={
            isListening
              ? {
                scale: [1, 1.04, 1],
                boxShadow: [
                  "0 0 0 0 rgba(14, 159, 142, 0.45)",
                  "0 0 0 18px rgba(14, 159, 142, 0)",
                ],
              }
              : { scale: 1, boxShadow: "0 8px 20px rgba(43, 58, 143, 0.16)" }
          }
          transition={
            isListening ? { duration: 1.1, repeat: Infinity } : { duration: 0.2 }
          }
          className={`flex min-h-[96px] w-full max-w-md items-center justify-center gap-4 rounded-3xl border-4 border-white px-8 py-5 text-[calc(24px*var(--text-scale))] font-extrabold shadow-xl ${isListening ? "bg-teal text-[#062B27]" : "bg-saffron text-[#1A1F36]"
            }`}
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-indigo text-white">
            <Mic className="h-8 w-8" aria-hidden="true" />
          </span>
          <span>{isListening ? "Listening... Tap to stop" : "Tap to speak"}</span>
        </motion.button>

        {/* Live listening / confirmation caption */}
        <div aria-live="polite" className="w-full space-y-3">
          {isListening && (
            <div className="space-y-2 rounded-2xl border border-[#E5DAC5] bg-cream p-4 text-left">
              <p className="text-[22px] font-bold text-[#1A1F36]">
                {interimCaption ||
                  listenNotice ||
                  (listeningMode === "sarvam"
                    ? "Listening... speak now"
                    : "Listening...")}
              </p>
              {!interimCaption && (
                <div
                  aria-label="Microphone sound level"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(audioLevel * 100)}
                  className="h-3 w-full overflow-hidden rounded-full bg-white"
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
              onSubmit={handleEditSubmit}
              className="space-y-2 rounded-2xl border border-indigo/30 bg-cream p-4 text-left"
            >
              <label htmlFor="elder-caption-edit" className="sr-only">
                Edit heard text
              </label>
              <input
                id="elder-caption-edit"
                type="text"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="min-h-[56px] w-full rounded-2xl border border-indigo/30 bg-white px-4 text-[20px] text-[#1A1F36]"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-indigo px-4 font-extrabold text-white"
                >
                  <Send className="h-5 w-5" aria-hidden="true" />
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingHeard(false)}
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border border-[#E5DAC5] bg-white px-4 font-bold text-[#1A1F36]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              </div>
            </form>
          )}

          {!isListening && !editingHeard && pendingConfirm && (
            <div className="space-y-3 rounded-2xl border-2 border-saffron bg-cream p-4 text-left">
              <p className="text-[22px] font-extrabold text-[#1A1F36]">
                Did you say: &apos;{pendingConfirm.text}&apos;?
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={onConfirmPending}
                  className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl bg-teal px-3 font-extrabold text-[#062B27]"
                >
                  <Check className="h-5 w-5" aria-hidden="true" />
                  <span>Yes</span>
                </button>
                <button
                  type="button"
                  onClick={onRetryListen}
                  className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-indigo bg-white px-3 font-bold text-indigo"
                >
                  <RotateCcw className="h-5 w-5" aria-hidden="true" />
                  <span>Say again</span>
                </button>
                <button
                  type="button"
                  onClick={() => startEditing(pendingConfirm.text)}
                  className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl border border-[#E5DAC5] bg-white px-3 font-bold text-[#1A1F36]"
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
              <p className="rounded-2xl border border-saffron bg-cream px-4 py-3 text-left text-[20px] font-bold text-[#1A1F36]">
                {listenNotice}
              </p>
            )}

          {!isListening &&
            !editingHeard &&
            !pendingConfirm &&
            !listenNotice &&
            lastHeardText && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5DAC5] bg-cream px-4 py-2 text-left">
                <p className="text-[20px] font-bold text-[#1A1F36]">
                  Heard: {lastHeardText}
                </p>
                <button
                  type="button"
                  onClick={() => startEditing(lastHeardText)}
                  className="inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-indigo/30 bg-white px-3 font-bold text-indigo"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Edit</span>
                </button>
              </div>
            )}
        </div>
      </section>

      {/* Full-width conversation panel */}
      {mode === "safety" ? (
        <SafetyCard
          inline
          lang={lang}
          reason={safetyReason}
          paired={paired}
          guideId={guideId}
          stepId={stepId}
          onContinue={onContinueFromCard}
          onFallbackToHandoff={onFallbackToHandoff}
        />
      ) : mode === "handoff" ? (
        <FamilyHandoff
          inline
          lang={lang}
          appName={activeAppName}
          stepName={stepName}
          situation={handoffSituation}
          paired={paired}
          guideId={guideId}
          stepId={stepId}
          contacts={contacts}
          contactName={contactName}
          contactPhone={contactPhone}
          contactConsent={contactConsent}
          onCancel={onContinueFromCard}
          onOpenSettings={onOpenSettings}
        />
      ) : mode === "done" ? (
        <SuccessCard
          inline
          message={completionMessage}
          actionLabel={completionActionLabel}
          onRestart={onRestart}
        />
      ) : (
        <section
          aria-label="Conversation"
          className="bb-card space-y-4 border-2 border-indigo/15 bg-white p-6"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="type-chip inline-flex rounded-full bg-saffron px-3.5 py-1 font-extrabold text-[#1A1F36]">
              {progressLabel}
            </span>
            {familyBadge && (
              <span className="inline-flex items-center rounded-full bg-teal/20 px-3.5 py-1 text-[15px] font-extrabold text-[#065E53]">
                {familyBadge}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <p className="type-instruction break-words leading-snug text-[#1A1F36]">
              {instructionText}
            </p>
            {showEnglishSub && (
              <p className="type-body break-words font-medium text-[#475569]">
                {englishSubtitle}
              </p>
            )}
            {missingVoiceNote && (
              <p className="type-meta rounded-xl bg-cream px-3 py-2 font-semibold text-indigo">
                {missingVoiceNote}
              </p>
            )}
          </div>

          {showGuideChips && (
            <AvailableGuideChips
              lang={lang}
              onSelectGuide={onSelectGuide}
              onTellFamily={onTellFamily}
              teachRequestText={teachRequestText}
              contacts={contacts}
            />
          )}

          {showTextFallback ? (
            <TextFallbackBar
              inputId="elder-text-fallback"
              onSubmitText={onSubmitText}
              onDone={onDone}
              onRepeat={onRepeat}
              onHelp={onHelp}
            />
          ) : (
            <div
              className={`grid gap-3 pt-1 ${showBackButton ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-3"
                }`}
            >
              <button
                type="button"
                onClick={onRepeat}
                aria-label="Repeat"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#E5DAC5] bg-cream px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
              >
                <RotateCcw className="h-5 w-5 text-indigo" aria-hidden="true" />
                <span>Repeat</span>
              </button>

              <button
                type="button"
                onClick={onDone}
                aria-label="Done"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-teal px-3 py-2 text-[18px] font-extrabold text-[#062B27]"
              >
                <Check className="h-5 w-5" aria-hidden="true" />
                <span>Done</span>
              </button>

              {showBackButton && onSimplify && (
                <button
                  type="button"
                  onClick={onSimplify}
                  aria-label="Say it simpler"
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#E5DAC5] bg-cream px-3 py-2 text-[18px] font-bold text-indigo"
                >
                  <Sparkles className="h-5 w-5 shrink-0 text-[#F28C28]" aria-hidden="true" />
                  <span>Say it simpler</span>
                </button>
              )}

              {showBackButton && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Back"
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#E5DAC5] bg-cream px-3 py-2 text-[18px] font-bold text-[#1A1F36]"
                >
                  <ArrowLeft className="h-5 w-5 text-indigo" aria-hidden="true" />
                  <span>Back</span>
                </button>
              )}

              {showBackButton && onTellWhatYouSee && (
                <button
                  type="button"
                  onClick={onTellWhatYouSee}
                  aria-label="Tell me what you see"
                  className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-indigo/25 bg-white px-3 py-2 text-[18px] font-bold text-indigo"
                >
                  <Eye className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Tell me what you see</span>
                </button>
              )}

              <button
                type="button"
                onClick={onHelp}
                aria-label="Help"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-saffron px-3 py-2 text-[18px] font-extrabold text-[#1A1F36]"
              >
                <HelpCircle className="h-5 w-5" aria-hidden="true" />
                <span>Help</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* Three big quick buttons */}
      <section
        aria-label="Quick help actions"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        <button
          type="button"
          onClick={onShowMyScreen}
          className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl bg-teal px-4 py-3 text-[20px] font-extrabold text-[#062B27] shadow-sm transition hover:brightness-95"
        >
          <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>Show my screen</span>
        </button>

        <button
          type="button"
          onClick={onTellFamily}
          className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl bg-indigo px-4 py-3 text-[20px] font-extrabold text-white shadow-sm transition hover:brightness-110"
        >
          <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>Tell my family</span>
        </button>

        <button
          type="button"
          onClick={onWhatCanYouHelpWith}
          className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl border-2 border-indigo bg-white px-4 py-3 text-[20px] font-extrabold text-indigo shadow-sm transition hover:bg-cream"
        >
          <BookOpen className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>What can you help with?</span>
        </button>
      </section>

      {!speechSupported && (
        <p className="rounded-2xl border-2 border-saffron bg-white p-4 text-[18px] font-bold text-[#1A1F36]">
          Voice works best in Google Chrome. You can still type above.
        </p>
      )}

      {micDenied && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border-2 border-saffron bg-white p-4 text-[18px] font-semibold text-[#1A1F36]"
        >
          <MicOff className="mt-1 h-6 w-6 shrink-0 text-indigo" aria-hidden="true" />
          <span>
            Microphone access is turned off. Allow microphone access in your
            browser settings or type above.
          </span>
        </div>
      )}
    </div>
  );
}
