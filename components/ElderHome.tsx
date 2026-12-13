/**
 * Elder home shown at "/": the saffron mic hero (sits on the indigo header band; what
 * was heard shows in a warm card below it), the indigo step card (Step X of Y, the
 * instruction, one primary Done and secondary actions), the teal "not connected" card
 * and the family actions. Safety, family hand-off and success cards replace the step
 * card when they apply. Colour = meaning, see components/ui/tones.ts.
 */
"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Eye,
  HelpCircle,
  Link2,
  Mic,
  MicOff,
  Pencil,
  RotateCcw,
  Send,
  Square,
  Users,
  Volume2,
  Lightbulb,
  ListChecks,
  MessageCircle,
  X,
} from "lucide-react";
import { AvailableGuideChips } from "@/components/AvailableGuideChips";
import { CallConfirmCard } from "@/components/CallConfirmCard";
import { FamilyHandoff, type HandoffSituation } from "@/components/FamilyHandoff";
import { SafetyCard } from "@/components/SafetyCard";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import { Badge, Button, Card, IconTile, Kolam, SectionTitle } from "@/components/ui";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import type { TurnProof } from "@/components/TranscriptPanel";
import type { EngineMode } from "@/lib/engine";
import { formatDidYouSay, formatStepOf, MESSAGES } from "@/lib/messages";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
import { redact } from "@/lib/redact";
import type { SafetyReason } from "@/lib/safety";
import type { Guide, Lang } from "@/lib/types";

interface ElderHomeProps {
  lang: Lang;
  mode: EngineMode;
  stepIndex: number;
  totalSteps: number;
  instructionText: string;
  englishSubtitle?: string | null;
  targetWord?: string | null;
  startPhrase?: string | null;
  isListening: boolean;
  isProcessing?: boolean;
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
  usingBrowserVoice?: boolean;
  voiceGuidanceEnabled?: boolean;
  voiceGuidanceActive?: boolean;
  voiceWindowActive?: boolean;
  welcomeBackVisible?: boolean;
  proofMode?: boolean;
  lastTurnProof?: TurnProof | null;
  showGuideChips: boolean;
  familyGuides?: readonly Guide[];
  showLanguageButtons?: boolean;
  onSelectLanguage?: (lang: Lang) => void;
  /** Unknown-task request text for "Ask my family to teach me" (paired phones only). */
  teachRequestText?: string | null;
  homeAiQuestion?: string | null;
  homeAiLang?: Lang | null;
  showBrowserLanguageChoices?: boolean;
  onSelectBrowserLanguage?: (lang: Lang) => void;
  llmAvailable?: boolean;
  safetyReason: SafetyReason | null;
  scamFlagged: boolean;
  paired: boolean;
  disconnectedNotice?: boolean;
  familyBadge?: string | null;
  contacts?: readonly FamilyContactView[];
  pendingCallTarget?: FamilyContactView | null;
  onDismissCallConfirm?: () => void;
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
  onStartVoiceGuidance?: () => void;
  onStopListening?: () => void;
  onTypeInstead?: () => void;
  onWelcomeBackTap?: () => void;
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
  onWhatCanYouHelpWith: () => void;
  onContinueFromCard: () => void;
  onFallbackToHandoff: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
}

export function ElderHome({
  lang,
  mode,
  stepIndex,
  totalSteps,
  instructionText,
  englishSubtitle = null,
  targetWord = null,
  startPhrase = null,
  isListening,
  isProcessing = false,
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
  usingBrowserVoice = false,
  voiceGuidanceEnabled = false,
  voiceGuidanceActive = false,
  voiceWindowActive = false,
  welcomeBackVisible = false,
  proofMode = false,
  lastTurnProof = null,
  showGuideChips,
  familyGuides = [],
  showLanguageButtons = false,
  onSelectLanguage,
  teachRequestText = null,
  homeAiQuestion = null,
  homeAiLang = null,
  showBrowserLanguageChoices = false,
  onSelectBrowserLanguage,
  llmAvailable = false,
  safetyReason,
  scamFlagged,
  paired,
  disconnectedNotice = false,
  familyBadge = null,
  contacts = [],
  pendingCallTarget = null,
  onDismissCallConfirm,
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
  onStartVoiceGuidance,
  onStopListening,
  onTypeInstead,
  onWelcomeBackTap,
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
  const inGuide = mode !== "idle" && totalSteps > 0;
  const progressLabel = inGuide
    ? formatStepOf(lang, Math.min(stepIndex + 1, totalSteps), totalSteps)
    : MESSAGES.voiceHelperLabel[lang];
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
    <div aria-label="Elder home" className="bb-elder-home w-full space-y-6">
      {pendingCallTarget && onDismissCallConfirm && (
        <CallConfirmCard
          lang={lang}
          contact={pendingCallTarget}
          onCancel={onDismissCallConfirm}
        />
      )}

      {/* Hero card sits on the indigo header band: centred 112px marigold disc, static dotted ring, label below */}
      <Card as="section" className="bb-voice-hero flex flex-col items-center gap-4 rounded-[28px] p-5 text-center sm:p-7">
        {!inGuide && mode === "idle" && (
          <p className="font-display text-[calc(24px*var(--text-scale))] leading-snug text-primary">
            {MESSAGES.elderGreeting[lang]}
          </p>
        )}
        <button
          type="button"
          onClick={onMicTap}
          aria-label={
            isProcessing
              ? MESSAGES.processingLabel[lang]
              : isListening
              ? MESSAGES.listeningTapToStop[lang]
              : MESSAGES.tapToSpeakBtn[lang]
          }
          data-orb-state={mode === "done" ? "success" : mode === "safety" ? "error" : isProcessing ? "processing" : isListening ? "listening" : lastHeardText ? "responding" : "ready"}
          className="bb-voice-control flex min-h-[64px] w-full flex-col items-center justify-center gap-3 rounded-[24px] border px-4 py-5 text-center transition-[colors,transform] duration-100 ease-out active:scale-[0.99] motion-reduce:transform-none"
        >
          <span
            aria-hidden="true"
            className="bb-voice-orbit flex h-[152px] w-[152px] shrink-0 items-center justify-center rounded-full border p-2"
          >
            <span className="bb-voice-sphere relative flex h-[132px] w-[132px] items-center justify-center rounded-full text-white">
              <span className="bb-voice-core absolute inset-0 rounded-full" />
              <Mic className="relative z-10 h-12 w-12" aria-hidden="true" />
            </span>
          </span>
          <span className="flex min-w-0 max-w-full flex-col items-center gap-1">
            <span className="text-[calc(26px*var(--text-scale))] font-bold leading-snug text-ink">
              {isProcessing
                ? MESSAGES.processingLabel[lang]
                : isListening
                ? MESSAGES.listeningTapToStop[lang]
                : MESSAGES.tapToSpeakBtn[lang]}
            </span>
            {lang !== "en" && (
              <span className="text-[calc(15px*var(--text-scale))] font-medium text-muted">
                {isProcessing
                  ? MESSAGES.processingLabel.en
                  : isListening
                  ? MESSAGES.listeningTapToStop.en
                  : MESSAGES.tapToSpeakBtn.en}
              </span>
            )}
          </span>
        </button>

        {/* Live listening / confirmation caption */}
        <div aria-live="polite" className="w-full space-y-3 text-left empty:hidden">
          {welcomeBackVisible && voiceGuidanceActive && onWelcomeBackTap && (
            <button
              type="button"
              onClick={onWelcomeBackTap}
              aria-label={MESSAGES.welcomeBackTapToTalk[lang]}
              className="flex min-h-[72px] w-full items-center justify-center gap-3 rounded-card border-2 border-primary bg-primary px-5 py-4 text-[22px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover"
            >
              <Mic className="h-7 w-7 shrink-0" aria-hidden="true" />
              <span>{MESSAGES.welcomeBackTapToTalk[lang]}</span>
            </button>
          )}

          {isListening && (
            <div
              data-testid="listening-window"
              className="bb-kolam-dots relative space-y-3 overflow-hidden rounded-[20px] border border-white/15 bg-primary p-4 text-white shadow-soft"
            >
              <Kolam
                size={84}
                color="#FBF3E3"
                opacity={0.14}
                className="pointer-events-none absolute -right-4 -top-4"
              />
              {/* Stack listening status cleanly above buttons so words never squeeze vertically. */}
              <div className="relative z-10 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="relative flex h-12 w-12 shrink-0 items-center justify-center"
                >
                  <span className="bb-listen-ring-1 absolute inset-0 rounded-full border-2 border-accent" />
                  <span className="bb-listen-ring-2 absolute inset-0 rounded-full border-2 border-accent" />
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-accent text-ink">
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  </span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="type-body font-bold text-white">
                    {interimCaption ||
                      listenNotice ||
                      (listeningMode === "sarvam"
                        ? "Listening... speak now"
                        : MESSAGES.listeningShort[lang])}
                  </p>
                  {voiceWindowActive && (
                    <p className="text-[16px] font-medium text-page/90">
                      {MESSAGES.voiceWindowHint[lang]}
                    </p>
                  )}
                </div>
              </div>
              {!interimCaption && (
                <div
                  aria-label={MESSAGES.micSoundLevelAria[lang]}
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(audioLevel * 100)}
                  className="relative z-10 h-2 w-full overflow-hidden rounded-full bg-white/20"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-colors duration-100"
                    style={{
                      width: `${Math.round(Math.max(10, audioLevel * 100))}%`,
                    }}
                  />
                </div>
              )}
              <div className="relative z-10 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onStopListening ?? onMicTap}
                  aria-label={MESSAGES.stopListeningBtn[lang]}
                  className="bb-stop-listening inline-flex min-h-16 min-w-[120px] flex-1 items-center justify-center gap-2 rounded-control border px-4 py-2 text-[18px] font-bold shadow-soft transition-[colors,transform] duration-100 ease-out active:scale-[0.98] motion-reduce:transform-none"
                >
                  <Square className="h-5 w-5 shrink-0 fill-current" aria-hidden="true" />
                  <span>{MESSAGES.stopListeningBtn[lang]}</span>
                </button>
                {onTypeInstead && (
                  <button
                    type="button"
                    onClick={onTypeInstead}
                    aria-label={MESSAGES.typeInsteadBtn[lang]}
                    className="inline-flex min-h-16 min-w-[140px] flex-1 items-center justify-center gap-2 rounded-control border border-white/40 bg-white/10 px-4 py-2 text-[18px] font-bold text-white transition-[colors,transform] duration-100 ease-out hover:bg-white/20 active:scale-[0.98] motion-reduce:transform-none"
                  >
                    <Pencil className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{MESSAGES.typeInsteadBtn[lang]}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!isListening && editingHeard && (
            <form
              onSubmit={handleEditSubmit}
              className="space-y-3 rounded-control border border-primary/20 bg-primary-soft/60 p-4"
            >
              <label htmlFor="elder-caption-edit" className="sr-only">
                Edit heard text
              </label>
              <input
                id="elder-caption-edit"
                type="text"
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                className="min-h-[60px] w-full min-w-0 rounded-control border border-line bg-surface px-4 text-[calc(20px*var(--text-scale))] text-ink hover:border-muted"
              />
              <div className="grid grid-cols-1 gap-3 min-[340px]:grid-cols-2">
                <Button type="submit" variant="primary" size="elder" icon={Send} aria-label={MESSAGES.sendBtn[lang]}>
                  {MESSAGES.sendBtn[lang]}
                </Button>
                <Button
                  variant="secondary"
                  size="elder"
                  icon={X}
                  aria-label={MESSAGES.cancelBtn[lang]}
                  onClick={() => setEditingHeard(false)}
                >
                  {MESSAGES.cancelBtn[lang]}
                </Button>
              </div>
            </form>
          )}

          {!isListening && !editingHeard && pendingConfirm && (
            <div className="space-y-3 rounded-control border border-primary/20 bg-primary-soft/60 p-4">
              <p className="type-body font-bold text-ink">
                {formatDidYouSay(lang, pendingConfirm.text)}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Button variant="primary" size="elder" icon={Check} aria-label={MESSAGES.yesBtn[lang]} onClick={onConfirmPending}>
                  {MESSAGES.yesBtn[lang]}
                </Button>
                <Button variant="secondary" size="elder" icon={RotateCcw} aria-label={MESSAGES.sayAgainBtn[lang]} onClick={onRetryListen}>
                  {MESSAGES.sayAgainBtn[lang]}
                </Button>
                <Button
                  variant="secondary"
                  size="elder"
                  icon={Pencil}
                  aria-label={MESSAGES.editBtn[lang]}
                  onClick={() => startEditing(pendingConfirm.text)}
                >
                  {MESSAGES.editBtn[lang]}
                </Button>
              </div>
            </div>
          )}

          {!isListening && !editingHeard && !pendingConfirm && listenNotice && (
            <p className="type-body rounded-control border border-warning/30 bg-warning-soft px-4 py-3 font-bold text-warning-ink">
              {listenNotice}
            </p>
          )}

          {!isListening && showBrowserLanguageChoices && (
            <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-control border border-line bg-page px-3 py-2" aria-label={MESSAGES.speakInLabel[lang]}>
              <span className="text-[16px] font-bold text-ink">{MESSAGES.speakInLabel[lang]}</span>
              {([['en', MESSAGES.speechLanguageEnglish[lang]], ['ta', MESSAGES.speechLanguageTamil[lang]], ['hi', MESSAGES.speechLanguageHindi[lang]]] as const).map(([choice, label]) => (
                <button key={choice} type="button" onClick={() => onSelectBrowserLanguage?.(choice)} className="min-h-12 rounded-control border border-primary/30 px-3 py-1 text-[16px] font-bold text-primary" aria-label={`${MESSAGES.speakInLabel[lang]} ${label}`}>
                  {label}
                </button>
              ))}
            </div>
          )}

          {!isListening &&
            !editingHeard &&
            !pendingConfirm &&
            !listenNotice &&
            lastHeardText && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/20 bg-primary-soft/60 px-4 py-2">
                <p className="type-body min-w-0 flex-1 font-bold text-ink">
                  {MESSAGES.heardPrefix[lang]} {lastHeardText}
                </p>
                <Button
                  variant="ghost"
                  icon={Pencil}
                  aria-label={MESSAGES.editBtn[lang]}
                  onClick={() => startEditing(lastHeardText)}
                >
                  {MESSAGES.editBtn[lang]}
                </Button>
              </div>
            )}
        </div>
      </Card>

      {/* The current reply or step, or the safety / family / success card */}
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
          lang={lang}
          stepCount={totalSteps > 0 ? totalSteps : undefined}
          startPhrase={startPhrase}
          message={completionMessage}
          actionLabel={completionActionLabel}
          onRestart={onRestart}
        />
      ) : (
        <Card as="section" aria-label="Conversation" tone="guide" className="bb-conversation-card space-y-5 rounded-[24px]">
          <div className="flex flex-wrap items-center gap-3">
            <IconTile icon={inGuide ? ListChecks : MessageCircle} tone="guide" />
            <Badge tone="primary">{progressLabel}</Badge>
            {voiceGuidanceActive && inGuide && (
              <Badge tone="success">{MESSAGES.voiceSessionActiveBadge[lang]}</Badge>
            )}
            {usingBrowserVoice && (
              <Badge tone="primary">{MESSAGES.basicVoiceBadge[lang]}</Badge>
            )}
            {familyBadge && <Badge tone="success">{familyBadge}</Badge>}
          </div>

          {inGuide && totalSteps > 0 && (
            <div aria-hidden="true" className="flex w-full gap-[6px]">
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

          <div className="space-y-3">
            <p className="type-instruction break-words text-ink">{instructionText}</p>
            {showEnglishSub && (
              <p className="type-body break-words text-muted">{englishSubtitle}</p>
            )}
            {inGuide && targetWord && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex min-h-[42px] max-w-full flex-wrap items-center gap-2 rounded-full border-2 border-accent bg-surface px-3.5 py-1 text-[calc(17px*var(--text-scale))] font-bold text-ink">
                  <Eye className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="text-muted">{MESSAGES.lookForThisLabel[lang]}:</span>
                  <span>{targetWord}</span>
                </span>
              </div>
            )}
            {missingVoiceNote && (
              <p className="type-meta rounded-control bg-page px-3 py-2 text-muted">
                {missingVoiceNote}
              </p>
            )}
            {proofMode && lastTurnProof && (
              <p
                data-testid="proof-mode-chip"
                className="inline-block max-w-full break-words rounded-control border border-line bg-page px-2.5 py-1 font-mono text-[13px] font-bold text-primary"
              >
                {`route: ${lastTurnProof.route} | lang: ${lastTurnProof.langSource} | stt: ${lastTurnProof.sttSource} | ${lastTurnProof.latencyMs}ms`}
              </p>
            )}
          </div>

          {showLanguageButtons && onSelectLanguage && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="group" aria-label="Choose language">
              <Button
                variant="secondary"
                size="elder"
                aria-label="English"
                onClick={() => onSelectLanguage("en")}
              >
                English
              </Button>
              <Button
                variant="secondary"
                size="elder"
                aria-label="Tamil"
                onClick={() => onSelectLanguage("ta")}
              >
                தமிழ்
              </Button>
              <Button
                variant="secondary"
                size="elder"
                aria-label="Hindi"
                onClick={() => onSelectLanguage("hi")}
              >
                हिंदी
              </Button>
            </div>
          )}

          {showGuideChips && (
            <AvailableGuideChips
              lang={lang}
              onSelectGuide={onSelectGuide}
              onTellFamily={onTellFamily}
              teachRequestText={teachRequestText}
              contacts={contacts}
              homeAiQuestion={homeAiQuestion}
              homeAiLang={homeAiLang}
              llmAvailable={llmAvailable}
              paired={paired}
              proofMode={proofMode}
              onFallbackToHandoff={onFallbackToHandoff}
            />
          )}

          {paired && mode === "idle" && !showGuideChips && familyGuides.length > 0 && (
            <section
              aria-label={MESSAGES.familyTaughtTasksHeading[lang]}
              className="space-y-3 rounded-card border border-primary/20 bg-surface p-4 shadow-soft"
            >
              <SectionTitle icon={BookOpen} tone="guide" as="h3" size="elder">
                {MESSAGES.familyTaughtTasksHeading[lang]}
              </SectionTitle>
              <div className="flex flex-wrap gap-3">
                {familyGuides.map((guide) => {
                  const guideLang = guide.languages?.[0] ?? lang;
                  const title = guide.title[guideLang] ?? guide.title[lang];
                  return (
                    <Button
                      key={guide.guide_id}
                      variant="secondary"
                      size="elder"
                      icon={BookOpen}
                      aria-label={title}
                      onClick={() => onSelectGuide(guide.guide_id)}
                    >
                      {title}
                    </Button>
                  );
                })}
              </div>
            </section>
          )}

          {showTextFallback ? (
            <TextFallbackBar
              inputId="elder-text-fallback"
              lang={lang}
              onSubmitText={onSubmitText}
              onDone={onDone}
              onRepeat={onRepeat}
              onHelp={onHelp}
            />
          ) : inGuide ? (
            <div className="space-y-3">
              {voiceGuidanceEnabled &&
                !voiceGuidanceActive &&
                !welcomeBackVisible &&
                !micDenied &&
                onStartVoiceGuidance && (
                  <Button
                    variant="secondary"
                    size="elder"
                    icon={Volume2}
                    aria-label={MESSAGES.startVoiceGuidanceBtn[lang]}
                    fullWidth
                    onClick={onStartVoiceGuidance}
                  >
                    {MESSAGES.startVoiceGuidanceBtn[lang]}
                  </Button>
                )}
              {/* One primary action per card */}
              <Button variant="primary" size="elder" icon={Check} aria-label={MESSAGES.doneBtn[lang]} fullWidth onClick={onDone}>
                {MESSAGES.doneBtn[lang]}
              </Button>

              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                <Button variant="secondary" className="flex-col gap-1" size="elder" icon={RotateCcw} aria-label={MESSAGES.repeatBtn[lang]} onClick={onRepeat}>
                  {MESSAGES.repeatBtn[lang]}
                </Button>
                {showBackButton && onSimplify && (
                  <Button variant="secondary" className="flex-col gap-1" size="elder" icon={Lightbulb} aria-label={MESSAGES.simplerBtn[lang]} onClick={onSimplify}>
                    {MESSAGES.simplerBtn[lang]}
                  </Button>
                )}
                {showBackButton && (
                  <Button variant="secondary" className="flex-col gap-1" size="elder" icon={ArrowLeft} aria-label={MESSAGES.backBtn[lang]} onClick={onBack}>
                    {MESSAGES.backBtn[lang]}
                  </Button>
                )}
                {showBackButton && onTellWhatYouSee && (
                  <Button
                    variant="secondary" className="flex-col gap-1"
                    size="elder"
                    icon={Eye}
                    aria-label={MESSAGES.tellWhatYouSeeBtn[lang]}
                    onClick={onTellWhatYouSee}
                  >
                    {MESSAGES.tellWhatYouSeeBtn[lang]}
                  </Button>
                )}
                <Button
                  variant="warning"
                  size="elder"
                  icon={HelpCircle}
                  aria-label={MESSAGES.helpBtn[lang]}
                  onClick={onHelp}
                  className={showBackButton ? "min-[380px]:col-span-2" : "flex-col gap-1"}
                >
                  {MESSAGES.helpBtn[lang]}
                </Button>
              </div>
            </div>
          ) : null}
        </Card>
      )}

      {/* Not connected: one calm banner with Connect (hidden during safety alert) */}
      {!paired && mode !== "safety" && (
        <Card
          as="section"
          aria-label={MESSAGES.notConnectedTitle[lang]}
          tone="family"
          className="space-y-4 rounded-[24px]"
        >
          <div className="space-y-2">
            <SectionTitle icon={Link2} tone="family" as="p" stack>
              {MESSAGES.notConnectedTitle[lang]}
            </SectionTitle>
            <p className="type-body text-muted">
              {disconnectedNotice
                ? MESSAGES.noLongerConnectedSpoken[lang]
                : MESSAGES.notConnectedBody[lang]}
            </p>
          </div>
          <Button
            href="/connect"
            aria-label={MESSAGES.connectBtn[lang]}
            variant="family"
            size="elder"
            icon={Link2}
            fullWidth
          >
            {MESSAGES.connectBtn[lang]}
          </Button>
        </Card>
      )}

      {/* Family and discovery: quiet, below the main task (hidden during safety alert) */}
      {mode !== "safety" && (
        <section aria-label="Quick help actions" className="space-y-3">
          <p className="type-body text-muted">{MESSAGES.tellFamilyHint[lang]}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button variant="family" size="elder" icon={Users} aria-label={MESSAGES.tellMyFamilyBtn[lang]} onClick={onTellFamily}>
              {MESSAGES.tellMyFamilyBtn[lang]}
            </Button>
            <Button
              variant="link"
              size="elder"
              icon={BookOpen}
              aria-label={MESSAGES.whatCanYouHelpBtn[lang]}
              onClick={onWhatCanYouHelpWith}
            >
              {MESSAGES.whatCanYouHelpBtn[lang]}
            </Button>
          </div>
        </section>
      )}

      {!speechSupported && (
        <p className="type-body rounded-control border border-warning/30 bg-warning-soft p-4 text-warning-ink">
          {MESSAGES.chromeVoiceNote[lang]}
        </p>
      )}

      {micDenied && (
        <div
          role="alert"
          className="type-body flex items-start gap-3 rounded-control border border-warning/30 bg-warning-soft p-4 text-warning-ink"
        >
          <MicOff className="mt-1 h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.micOffNote[lang]}</span>
        </div>
      )}

      <footer aria-label="Home footer" className="border-t border-line pt-4">
        <Button href="/how-it-works" variant="ghost" fullWidth>
          {MESSAGES.howItWorksBtn[lang]}
        </Button>
      </footer>
    </div>
  );
}
