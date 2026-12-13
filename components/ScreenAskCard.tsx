/**
 * Voice-first "Ask about this screen" card for /screen and ScreenHelp.
 * Flow:
 *  1. Elder speaks via the big mic button (reusing lib/speech) or taps "Type instead".
 *  2. Text is immediately redacted (4-8 digits) and run through lib/safety; risky
 *     questions open SafetyCard inline without calling AI or family ask.
 *  3. Safe questions reveal "Ask BharatByte AI" (only when llmAvailable) and
 *     "Ask my family" (only when paired, reusing AskFamilyToTeach; else linking to /connect).
 *  4. Tapping "Ask BharatByte AI" opens a privacy preview ("Not the picture") before
 *     calling POST /api/screen/ask with the redacted question + sanitized words only.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  Check,
  GraduationCap,
  Keyboard,
  Link2,
  MessageSquare,
  Mic,
  Play,
  Send,
  ShieldCheck,
  Square,
  Users,
  X,
  ScanSearch,
} from "lucide-react";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
import { IconTile } from "@/components/ui";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { SafetyCard } from "@/components/SafetyCard";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { COMMAND_PHRASES, detectCommand } from "@/lib/commands";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { scorePhraseMatch } from "@/lib/matcher";
import { normalize } from "@/lib/normalize";
import {
  cleanGuideTitle,
  suggestGuideForQuestion,
} from "@/lib/guides/suggestForQuestion";
import {
  formatFamilyTaughtGuide,
  formatOfficialMatchGuide,
  formatProofSentLines,
  formatSafetyReply,
  formatScreenAskPrivacyReceipt,
  MESSAGES,
} from "@/lib/messages";
import { loadPrefs } from "@/lib/prefs";
import { detectQuestionLang } from "@/lib/questionLang";
import { redact } from "@/lib/redact";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import {
  askAboutScreen,
  type ScreenAskSentPayload,
} from "@/lib/screen/askClient";
import { getGuideAppDisplayName, isPaymentTargetWord } from "@/lib/screen/detectApp";
import type { ScreenLine, ScreenZone } from "@/lib/screen/screenLines";
import { isRecognitionSupported, listenOnce, speak } from "@/lib/speech";
import { stopAllAudio } from "@/lib/stopAll";
import { prepareTeachRequestText } from "@/lib/teachRequest";
import type { Lang } from "@/lib/types";

export interface ScreenAiAnswer {
  replyText: string;
  targetText: string | null;
  cannotHelp: boolean;
  replyLang: Lang;
}

export interface ScreenAskCardProps {
  lang: Lang;
  screenLines: ScreenLine[];
  appName?: string | null;
  llmAvailable: boolean;
  sarvamAvailable: boolean;
  paired: boolean;
  contacts?: readonly FamilyContactView[];
  /** Pre-fills a question (used on active-guide fallback when target_words don't match). */
  initialQuestion?: string | null;
  /** Hides the "Ask my family" block in compact active-guide fallback mode. */
  compactActiveGuide?: boolean;
  proofMode?: boolean;
  onAiAnswer?: (answer: ScreenAiAnswer) => void;
  onTellWhatYouSee?: () => void;
  onSelectGuide?: (guideId: string, stepIndex?: number) => void;
  onQuestionStateChange?: (hasQuestion: boolean) => void;
  onExit?: () => void;
}

type AskPhase = "idle" | "ai_preview" | "ai_sending" | "ai_done" | "ai_error";

/**
 * Distinguishes questions ("payment mudinjidha?", "is payment done?") from explicit
 * "done" statements so voice/typed questions are sent to AI instead of closing ScreenHelp.
 */
function isQuestionText(text: string): boolean {
  if (/[?？]\s*$/.test(text)) return true;
  if (
    /\b(?:how|what|why|where|when|which|did|does|eppadi|epdi|enna|enga|enge|eppo|yen|kaise|kya|kahan|kidhar|kab|kyun|mudinjidha|mudinchidha|aacha|aagiducha)\b/i.test(
      text
    )
  ) {
    return true;
  }
  return /(?:எப்படி|என்ன|எங்கே|क्या|कैसे|कहाँ)/u.test(text);
}

export function ScreenAskCard({
  lang,
  screenLines,
  appName = null,
  llmAvailable,
  sarvamAvailable,
  paired,
  contacts = [],
  initialQuestion = null,
  compactActiveGuide = false,
  proofMode,
  onAiAnswer,
  onTellWhatYouSee,
  onSelectGuide,
  onQuestionStateChange,
  onExit,
}: ScreenAskCardProps) {
  const [question, setQuestion] = useState(
    initialQuestion ? redact(initialQuestion).slice(0, 150) : ""
  );
  const [replyLang, setReplyLang] = useState<Lang>(() =>
    initialQuestion ? detectQuestionLang(initialQuestion, lang) : lang
  );
  const [typingOpen, setTypingOpen] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [micHint, setMicHint] = useState<string | null>(null);
  const [safetyReason, setSafetyReason] = useState<SafetyReason | null>(null);
  const [showWhatsappHandoff, setShowWhatsappHandoff] = useState(false);
  const [phase, setPhase] = useState<AskPhase>("idle");
  const sendingAiRef = useRef(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [lastSentPayload, setLastSentPayload] =
    useState<ScreenAskSentPayload | null>(null);
  const [prefsProofMode, setPrefsProofMode] = useState(false);

  useEffect(() => {
    setPrefsProofMode(Boolean(loadPrefs().proofMode));
  }, []);

  const effectiveProofMode = proofMode ?? prefsProofMode;

  useEffect(() => {
    if (initialQuestion) {
      const cleanedInitial = redact(initialQuestion).slice(0, 150);
      setQuestion(cleanedInitial);
      setReplyLang(detectQuestionLang(cleanedInitial, lang));
    }
  }, [initialQuestion, lang]);

  function acceptQuestion(rawText: string, sttLang: Lang | null = null) {
    const safeText = redact(rawText).replace(/\s+/g, " ").trim().slice(0, 150);
    if (!safeText) return;

    // Leave screen help right away on any explicit exit phrase (even in a question like
    // "how do I exit?"), or on non-question "done" phrases. Questions like "payment mudinjidha?"
    // must reach the AI instead of closing ScreenHelp.
    const normSafe = normalize(safeText);
    const hasExplicitExit = COMMAND_PHRASES.exit.some(
      (phrase) => scorePhraseMatch(normSafe, phrase, 0) !== null
    );
    const cmd = detectCommand(safeText);
    if (
      hasExplicitExit ||
      cmd === "exit" ||
      (cmd === "done" && !isQuestionText(safeText))
    ) {
      setSafetyReason(null);
      setQuestion("");
      setReplyLang(lang);
      setPhase("idle");
      setAiReply(null);
      onQuestionStateChange?.(false);
      onExit?.();
      return;
    }

    const safety = checkSafety(safeText);
    if (safety.risky) {
      setSafetyReason(safety.reason);
      setQuestion("");
      setReplyLang(lang);
      setPhase("idle");
      onQuestionStateChange?.(false);
      void speak(formatSafetyReply(lang, safety.reason), lang).catch(() => {});
      return;
    }

    setSafetyReason(null);
    setQuestion(safeText);
    setReplyLang(detectQuestionLang(safeText, lang, sttLang));
    setPhase("idle");
    setAiReply(null);
    onQuestionStateChange?.(true);
  }

  async function handleMicTap() {
    if (isListening) {
      stopAllAudio();
      setIsListening(false);
      return;
    }

    if (!isRecognitionSupported() && !sarvamAvailable) {
      setTypingOpen(true);
      return;
    }

    stopAllAudio();
    setMicHint(null);
    setSafetyReason(null);
    setIsListening(true);

    const result = await listenOnce(lang, {
      onPermissionDenied: () => {
        setTypingOpen(true);
      },
      onStatusMessage: (msg) => {
        setMicHint(msg);
      },
    });

    setIsListening(false);
    const cleaned = redact(result.text).trim();
    if (!cleaned) {
      setMicHint(MESSAGES.cannotHearMic[lang]);
      return;
    }

    acceptQuestion(cleaned, result.detectedLang ?? null);
  }

  function handleDraftSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!draftText.trim()) return;
    acceptQuestion(draftText, null);
    setTypingOpen(false);
    setDraftText("");
  }

  async function handleSendToAi() {
    if (!question || sendingAiRef.current) return;
    sendingAiRef.current = true;
    setPhase("ai_sending");
    try {
      const outcome = await askAboutScreen({
        question,
        screenLines,
        appName,
        lang: replyLang,
      });

      if (outcome.sentPayload) {
        setLastSentPayload(outcome.sentPayload);
      }

      if (outcome.kind === "safety") {
        setSafetyReason(outcome.reason);
        setPhase("idle");
        void speak(formatSafetyReply(lang, outcome.reason), lang).catch(() => {});
        return;
      }

      if (outcome.kind === "unavailable") {
        setPhase("ai_error");
        return;
      }

      // Never phrase a detected payment action as "tap here": always surface fixed caution.
      const displayReply =
        outcome.targetText && isPaymentTargetWord(outcome.targetText, screenLines)
          ? MESSAGES.paymentButtonWarning[outcome.replyLang]
          : outcome.replyText;

      setAiReply(displayReply);
      setPhase("ai_done");
      onAiAnswer?.({
        replyText: displayReply,
        targetText: outcome.targetText,
        cannotHelp: outcome.cannotHelp,
        replyLang: outcome.replyLang,
      });
    } finally {
      sendingAiRef.current = false;
    }
  }

  const familyPromptRaw = appName ? `On ${appName}: ${question}` : question;
  const teachRequest = question ? prepareTeachRequestText(familyPromptRaw) : null;
  const questionGuide =
    question && !safetyReason && !compactActiveGuide
      ? suggestGuideForQuestion(question, lang)
      : null;

  if (showWhatsappHandoff) {
    const prefs = loadPrefs();
    return (
      <div className="space-y-3">
        <FamilyHandoff
          inline
          lang={lang}
          appName={appName ?? undefined}
          stepName=""
          situation="scam"
          paired={paired}
          contacts={contacts}
          contactName={prefs.contactName}
          contactPhone={prefs.contactPhone}
          contactConsent={prefs.contactConsent}
          onCancel={() => setShowWhatsappHandoff(false)}
          onOpenSettings={() => {
            window.location.href = "/";
          }}
        />
      </div>
    );
  }

  // Compact mode for active-guide not_found/multiple fallback: only AI ask button & preview.
  if (compactActiveGuide) {
    if (!llmAvailable) {
      return (
        <p className="type-meta rounded-control border border-line bg-surface px-4 py-3 text-muted">
          {MESSAGES.aiUnavailableNote[lang]}
        </p>
      );
    }

    return (
      <section
        aria-label={MESSAGES.askAiBtn[lang]}
        className="space-y-3 rounded-card border border-primary/25 bg-surface p-4 shadow-soft"
      >
        {safetyReason && (
          <SafetyCard
            inline
            lang={lang}
            reason={safetyReason}
            paired={paired}
            onContinue={() => setSafetyReason(null)}
            onFallbackToHandoff={() => setShowWhatsappHandoff(true)}
          />
        )}

        {phase === "ai_done" && aiReply && (
          <div className="space-y-2 rounded-card border border-line border-l-4 border-l-primary bg-surface p-4">
            <p className="text-[14px] font-bold uppercase tracking-wide text-primary">
              {MESSAGES.aiSuggestionLabel[lang]}
            </p>
            <p className="type-body font-bold text-ink">{aiReply}</p>
            {lastSentPayload && (
              <AiProofAndReceipt
                lang={lang}
                payload={lastSentPayload}
                proofMode={effectiveProofMode}
              />
            )}
          </div>
        )}

        {(phase === "idle" || phase === "ai_done") && (
          <button
            type="button"
            onClick={() => setPhase("ai_preview")}
            aria-label={MESSAGES.askAiBtn[lang]}
            className="bg-primary flex min-h-[60px] w-full items-center justify-center gap-3 rounded-control px-5 py-3 text-[20px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover"
          >
            <Bot className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.askAiBtn[lang]}</span>
          </button>
        )}

        {(phase === "ai_preview" || phase === "ai_sending") && (
          <AiPreviewBox
            lang={lang}
            question={question}
            screenLines={screenLines}
            sending={phase === "ai_sending"}
            onSend={() => void handleSendToAi()}
            onCancel={() => setPhase("idle")}
          />
        )}

        {phase === "ai_error" && (
          <div className="space-y-2 rounded-control border border-warning/30 bg-warning-soft p-4">
            <p className="text-[20px] font-bold text-ink">
              {MESSAGES.aiHelpUnavailable[lang]}
            </p>
            {onTellWhatYouSee && (
              <button
                type="button"
                onClick={onTellWhatYouSee}
                aria-label={MESSAGES.tellWhatYouSeeBtn[lang]}
                className="flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
              >
                <MessageSquare className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.tellWhatYouSeeBtn[lang]}</span>
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label={MESSAGES.askAboutScreenTitle[lang]}
      className="space-y-4 rounded-card border border-line border-l-4 border-l-primary bg-surface p-4 shadow-soft sm:p-5"
    >
      {/* Screen help: tile + title, then a one-line prompt */}
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <IconTile icon={ScanSearch} tone="screen" />
          <h2 className="type-section min-w-0 text-ink">{MESSAGES.askAboutScreenTitle[lang]}</h2>
        </div>
        <p className="type-body text-muted">
          {MESSAGES.askAboutScreenVoicePrompt[lang]}
        </p>
      </div>

      {/* Inline safety card overrides normal ask actions */}
      {safetyReason && (
        <SafetyCard
          inline
          lang={lang}
          reason={safetyReason}
          paired={paired}
          onContinue={() => setSafetyReason(null)}
          onFallbackToHandoff={() => setShowWhatsappHandoff(true)}
        />
      )}

      {/* Voice button + Type instead toggle */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => void handleMicTap()}
          aria-label={
            isListening
              ? MESSAGES.listeningSpeakNow[lang]
              : MESSAGES.askAboutScreenMicLabel[lang]
          }
          className={`flex min-h-16 min-w-0 flex-1 items-center justify-center gap-3 rounded-control border px-5 py-3 text-[20px] font-bold transition-colors duration-150 ease-calm ${
            isListening
              ? "border-primary bg-primary-soft text-primary ring-4 ring-accent"
              : "border-primary bg-primary text-white hover:bg-primary-hover"
          }`}
        >
          {isListening ? (
            <Square className="h-6 w-6 shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="h-6 w-6 shrink-0" aria-hidden="true" />
          )}
          <span>
            {isListening
              ? MESSAGES.listeningSpeakNow[lang]
              : MESSAGES.askAboutScreenMicLabel[lang]}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTypingOpen((prev) => !prev)}
          aria-label={MESSAGES.typeInsteadBtn[lang]}
          className="flex min-h-16 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
        >
          <Keyboard className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.typeInsteadBtn[lang]}</span>
        </button>
      </div>

      {micHint && (
        <p className="rounded-control bg-page px-4 py-2 text-[20px] font-medium text-ink">
          {micHint}
        </p>
      )}

      {/* Fallback text box */}
      {typingOpen && (
        <form onSubmit={handleDraftSubmit} className="flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={MESSAGES.typeInsteadPlaceholder[lang]}
            aria-label={MESSAGES.typeInsteadPlaceholder[lang]}
            className="min-h-[60px] w-full min-w-0 flex-1 rounded-control border border-primary/35 bg-surface px-4 py-3 text-[20px] font-medium text-ink"
          />
          <button
            type="submit"
            aria-label={MESSAGES.useQuestionBtn[lang]}
            className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white hover:bg-primary-hover"
          >
            <Check className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.useQuestionBtn[lang]}</span>
          </button>
        </form>
      )}

      {/* Question captured -> optional matching guide card + AI / Family options */}
      {question && !safetyReason && (
        <div className="space-y-4">
          <div className="rounded-control border border-primary/20 bg-page px-4 py-3">
            <p className="text-[22px] font-bold text-ink">{question}</p>
          </div>

          {questionGuide && (() => {
            const rawTitle =
              questionGuide.title[lang] || questionGuide.title.en || "";
            const cleanedTitle = cleanGuideTitle(rawTitle);
            const isFamily = questionGuide.source === "family";
            return (
              <div
                data-testid="question-guide-suggestion"
                className={`space-y-3 rounded-control border p-4 shadow-soft ${
                  isFamily
                    ? "border-success bg-success-soft"
                    : "border-primary/30 bg-primary-soft"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {isFamily ? (
                      <GraduationCap
                        className="mt-0.5 h-6 w-6 shrink-0 text-success"
                        aria-hidden="true"
                      />
                    ) : (
                      <BookOpen
                        className="mt-0.5 h-6 w-6 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    )}
                    <p className="text-[20px] leading-snug font-bold text-ink">
                      {isFamily
                        ? formatFamilyTaughtGuide(lang, cleanedTitle)
                        : formatOfficialMatchGuide(lang, cleanedTitle)}
                    </p>
                  </div>
                  <span className="rounded-full bg-surface px-3 py-0.5 text-[16px] font-bold text-primary">
                    {getGuideAppDisplayName(questionGuide)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectGuide?.(questionGuide.guide_id, 0)}
                  aria-label={`${MESSAGES.startGuideBtn[lang]} ${cleanedTitle}`}
                  className={`flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control px-5 py-3 text-[20px] font-bold shadow-soft transition-colors ${
                    isFamily
                      ? "bg-primary text-white hover:bg-primary-hover"
                      : "bg-primary text-white hover:bg-primary-hover"
                  }`}
                >
                  <Play className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.startGuideBtn[lang]}</span>
                </button>
              </div>
            );
          })()}

          {phase === "ai_done" && aiReply && (
            <motion.div
              initial={{ opacity: 0, y: MOTION_TIMINGS.cardFadeUpY }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: MOTION_TIMINGS.cardFadeUpSec, ease: EASE_OUT }}
              className="space-y-2 rounded-card border border-line border-l-4 border-l-primary bg-surface p-4"
            >
              <span className="inline-flex items-center rounded-full bg-primary-soft px-3 py-0.5 text-[14px] font-bold text-primary">
                {MESSAGES.aiSuggestionLabel[lang]}
              </span>
              <p className="type-body font-bold text-ink">{aiReply}</p>
              {lastSentPayload && (
                <AiProofAndReceipt
                  lang={lang}
                  payload={lastSentPayload}
                  proofMode={effectiveProofMode}
                />
              )}
            </motion.div>
          )}

          {phase === "ai_error" && (
            <div className="space-y-2 rounded-control border border-warning/30 bg-warning-soft p-4">
              <p className="text-[20px] font-bold text-ink">
                {MESSAGES.aiHelpUnavailable[lang]}
              </p>
              {onTellWhatYouSee && (
                <button
                  type="button"
                  onClick={onTellWhatYouSee}
                  aria-label={MESSAGES.tellWhatYouSeeBtn[lang]}
                  className="flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
                >
                  <MessageSquare className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.tellWhatYouSeeBtn[lang]}</span>
                </button>
              )}
            </div>
          )}

          {(phase === "ai_preview" || phase === "ai_sending") && llmAvailable && (
            <AiPreviewBox
              lang={lang}
              question={question}
              screenLines={screenLines}
              sending={phase === "ai_sending"}
              onSend={() => void handleSendToAi()}
              onCancel={() => setPhase("idle")}
            />
          )}

          {(phase === "idle" || phase === "ai_error" || phase === "ai_done") && (
            <div className="space-y-3">
              {llmAvailable ? (
                <button
                  type="button"
                  onClick={() => setPhase("ai_preview")}
                  aria-label={MESSAGES.askAiBtn[lang]}
                  className="bg-primary flex min-h-[60px] w-full items-center justify-center gap-3 rounded-control px-5 py-3 text-[20px] font-bold text-white shadow-soft transition-colors hover:bg-primary-hover"
                >
                  <Bot className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.askAiBtn[lang]}</span>
                </button>
              ) : (
                <p className="type-meta rounded-control border border-line bg-surface px-4 py-3 text-muted">
                  {MESSAGES.aiUnavailableNote[lang]}
                </p>
              )}

              {paired && teachRequest ? (
                <AskFamilyToTeach
                  lang={lang}
                  requestText={teachRequest}
                  buttonLabel={MESSAGES.askFamilyBtn[lang]}
                  contacts={contacts}
                />
              ) : (
                <Link
                  href="/connect"
                  aria-label={MESSAGES.connectFamilyFirst[lang]}
                  className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-control border border-primary bg-surface px-5 py-3 text-[20px] font-bold text-primary"
                >
                  <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <Link2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.connectFamilyFirst[lang]}</span>
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const ZONE_BADGE_STYLES: Record<ScreenZone, string> = {
  top: "bg-primary-soft text-primary",
  middle: "bg-page text-muted",
  bottom: "bg-success-soft text-success-ink",
};

function AiProofAndReceipt({
  lang,
  payload,
  proofMode,
}: {
  lang: Lang;
  payload: ScreenAskSentPayload;
  proofMode: boolean;
}) {
  return (
    <div className="space-y-2 border-t border-line pt-2">
      <div className="flex items-start gap-2">
        <ShieldCheck
          className="mt-1 h-5 w-5 shrink-0 text-success"
          aria-hidden="true"
        />
        <p data-testid="screen-privacy-receipt" className="text-[18px] font-medium text-muted">
          {formatScreenAskPrivacyReceipt(lang, payload.screenLines.length)}
        </p>
      </div>
      {proofMode && (
        <div className="space-y-2">
          <p
            data-testid="screen-proof-sent"
            className="inline-block rounded-control border border-line bg-page px-2.5 py-1 font-mono text-[13px] font-bold text-primary"
          >
            {formatProofSentLines(lang, payload.screenLines.length)}
          </p>
          <details className="rounded-control border border-line bg-page p-2">
            <summary className="cursor-pointer font-mono text-[13px] font-bold text-ink">
              {MESSAGES.proofRequestBodyLabel[lang]}
            </summary>
            <pre
              data-testid="screen-proof-body"
              className="mt-2 max-h-48 overflow-auto font-mono text-[12px] text-ink"
            >
              {JSON.stringify(payload, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}

function getZoneLabel(zone: ScreenZone, lang: Lang): string {
  if (zone === "top") return MESSAGES.zoneTop[lang];
  if (zone === "bottom") return MESSAGES.zoneBottom[lang];
  return MESSAGES.zoneMiddle[lang];
}

interface AiPreviewBoxProps {
  lang: Lang;
  question: string;
  screenLines: ScreenLine[];
  sending: boolean;
  onSend: () => void;
  onCancel: () => void;
}

function AiPreviewBox({
  lang,
  question,
  screenLines,
  sending,
  onSend,
  onCancel,
}: AiPreviewBoxProps) {
  return (
    <div
      data-testid="screen-ai-preview"
      className="bg-surface space-y-4 rounded-control border border-primary/30 p-4 shadow-soft"
    >
      <p className="text-[22px] leading-snug font-bold text-primary">
        {MESSAGES.askAiPreviewIntro[lang]}
      </p>

      <div className="rounded-control border border-line border-l-4 border-l-primary bg-surface px-4 py-3">
        <p className="text-[20px] font-bold text-ink">{question}</p>
      </div>

      <div className="rounded-control border border-primary/20 bg-surface px-4 py-3">
        <p className="mb-2 text-[18px] font-bold text-muted">
          {MESSAGES.sendWordsLabel[lang]}
        </p>
        {screenLines.length > 0 ? (
          <ul
            aria-label={MESSAGES.sendWordsLabel[lang]}
            className="max-h-56 space-y-2 overflow-y-auto pr-1"
          >
            {screenLines.map((line, idx) => (
              <li
                key={`${line.zone}-${idx}-${line.text}`}
                className="flex items-start gap-2 rounded-control bg-page px-3 py-2 text-[20px] text-ink"
              >
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[16px] font-bold ${ZONE_BADGE_STYLES[line.zone]}`}
                >
                  {getZoneLabel(line.zone, lang)}
                </span>
                <span className="break-words">{line.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[20px] font-medium text-muted">
            {MESSAGES.screenWordsNone[lang]}
          </p>
        )}
      </div>

      <SlowActionNotice busy={sending} lang={lang} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={sending}
          onClick={onSend}
          aria-label={MESSAGES.teachSendBtn[lang]}
          className="inline-flex min-h-16 flex-1 items-center justify-center gap-2 rounded-control border border-primary bg-primary px-5 py-3 text-[20px] font-bold text-white transition-colors duration-150 ease-calm hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>
            {sending ? MESSAGES.teachSending[lang] : MESSAGES.teachSendBtn[lang]}
          </span>
        </button>

        <button
          type="button"
          disabled={sending}
          onClick={onCancel}
          aria-label={MESSAGES.teachCancelBtn[lang]}
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control border border-primary/35 bg-surface px-5 py-3 text-[20px] font-bold text-primary disabled:opacity-60"
        >
          <X className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.teachCancelBtn[lang]}</span>
        </button>
      </div>
    </div>
  );
}
