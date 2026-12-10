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

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  GraduationCap,
  Keyboard,
  Link2,
  MessageSquare,
  Mic,
  Play,
  Send,
  Sparkles,
  Square,
  Users,
  X,
} from "lucide-react";
import { AskFamilyToTeach } from "@/components/AskFamilyToTeach";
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
  formatSafetyReply,
  MESSAGES,
} from "@/lib/messages";
import { loadPrefs } from "@/lib/prefs";
import { detectQuestionLang } from "@/lib/questionLang";
import { redact } from "@/lib/redact";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import { askAboutScreen } from "@/lib/screen/askClient";
import { getGuideAppDisplayName } from "@/lib/screen/detectApp";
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
  const [aiReply, setAiReply] = useState<string | null>(null);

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
    if (!question) return;
    setPhase("ai_sending");
    const outcome = await askAboutScreen({
      question,
      screenLines,
      appName,
      lang: replyLang,
    });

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

    setAiReply(outcome.replyText);
    setPhase("ai_done");
    onAiAnswer?.({
      replyText: outcome.replyText,
      targetText: outcome.targetText,
      cannotHelp: outcome.cannotHelp,
      replyLang: outcome.replyLang,
    });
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
    if (!llmAvailable) return null;

    return (
      <section
        aria-label={MESSAGES.askAiBtn[lang]}
        className="space-y-3 rounded-3xl border-2 border-[#2B3A8F]/25 bg-white p-4 shadow-sm"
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

        {phase === "idle" && (
          <button
            type="button"
            onClick={() => setPhase("ai_preview")}
            aria-label={MESSAGES.askAiBtn[lang]}
            className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#2B3A8F] to-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-white shadow-md transition hover:brightness-110"
          >
            <Sparkles className="h-6 w-6 shrink-0" aria-hidden="true" />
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
          <div className="space-y-2 rounded-2xl border-2 border-[#F28C28] bg-[#FFF2DF] p-4">
            <p className="text-[20px] font-bold text-[#1A1F36]">
              {MESSAGES.aiHelpUnavailable[lang]}
            </p>
            {onTellWhatYouSee && (
              <button
                type="button"
                onClick={onTellWhatYouSee}
                aria-label={MESSAGES.tellWhatYouSeeBtn[lang]}
                className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[20px] font-extrabold text-[#1A1F36]"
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
      className="space-y-4 rounded-3xl border-2 border-[#F28C28]/40 bg-white p-5 shadow-md"
    >
      {/* Vibrant saffron-to-indigo gradient header */}
      <div className="flex items-start gap-3 rounded-2xl bg-gradient-to-r from-[#F28C28] via-[#B44A5B] to-[#2B3A8F] p-4 text-white shadow-sm">
        <Mic className="mt-0.5 h-7 w-7 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-[22px] font-extrabold leading-tight">
            {MESSAGES.askAboutScreenTitle[lang]}
          </h2>
          <p className="text-[20px] leading-snug font-semibold text-white/95">
            {MESSAGES.askAboutScreenVoicePrompt[lang]}
          </p>
        </div>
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
          className={`flex min-h-[64px] flex-1 items-center justify-center gap-3 rounded-2xl px-5 py-3 text-[20px] font-extrabold shadow-md transition ${
            isListening
              ? "bg-[#2B3A8F] text-white"
              : "bg-[#F28C28] text-[#1A1F36] hover:brightness-95"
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
          className="flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/35 bg-[#FFF8EE] px-4 py-3 text-[20px] font-bold text-[#2B3A8F]"
        >
          <Keyboard className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.typeInsteadBtn[lang]}</span>
        </button>
      </div>

      {micHint && (
        <p className="rounded-2xl bg-[#FFF8EE] px-4 py-2 text-[20px] font-semibold text-[#1A1F36]">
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
            className="min-h-[60px] flex-1 rounded-2xl border-2 border-[#2B3A8F]/35 bg-white px-4 py-3 text-[20px] font-medium text-[#1A1F36]"
          />
          <button
            type="submit"
            aria-label={MESSAGES.useQuestionBtn[lang]}
            className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-[#062B27]"
          >
            <Check className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.useQuestionBtn[lang]}</span>
          </button>
        </form>
      )}

      {/* Question captured -> optional matching guide card + AI / Family options */}
      {question && !safetyReason && (
        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-[#2B3A8F]/20 bg-[#FFF8EE] px-4 py-3">
            <p className="text-[22px] font-bold text-[#1A1F36]">{question}</p>
          </div>

          {questionGuide && (() => {
            const rawTitle =
              questionGuide.title[lang] || questionGuide.title.en || "";
            const cleanedTitle = cleanGuideTitle(rawTitle);
            const isFamily = questionGuide.source === "family";
            return (
              <div
                data-testid="question-guide-suggestion"
                className={`space-y-3 rounded-2xl border-2 p-4 shadow-sm ${
                  isFamily
                    ? "border-[#0E9F8E] bg-[#E6FBF7]"
                    : "border-[#2B3A8F]/30 bg-[#EEF0FF]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {isFamily ? (
                      <GraduationCap
                        className="mt-0.5 h-6 w-6 shrink-0 text-[#0E9F8E]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Sparkles
                        className="mt-0.5 h-6 w-6 shrink-0 text-[#2B3A8F]"
                        aria-hidden="true"
                      />
                    )}
                    <p className="text-[20px] leading-snug font-extrabold text-[#1A1F36]">
                      {isFamily
                        ? formatFamilyTaughtGuide(lang, cleanedTitle)
                        : formatOfficialMatchGuide(lang, cleanedTitle)}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-0.5 text-[14px] font-bold text-[#2B3A8F]">
                    {getGuideAppDisplayName(questionGuide)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectGuide?.(questionGuide.guide_id, 0)}
                  aria-label={`${MESSAGES.startGuideBtn[lang]} ${cleanedTitle}`}
                  className={`flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[20px] font-extrabold shadow-sm transition ${
                    isFamily
                      ? "bg-[#0E9F8E] text-[#062B27] hover:brightness-95"
                      : "bg-[#2B3A8F] text-white hover:brightness-110"
                  }`}
                >
                  <Play className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.startGuideBtn[lang]}</span>
                </button>
              </div>
            );
          })()}

          {phase === "ai_done" && aiReply && (
            <div className="rounded-2xl border-2 border-[#0E9F8E] bg-[#E6FBF7] p-4">
              <p className="text-[22px] leading-snug font-extrabold text-[#1A1F36]">
                {aiReply}
              </p>
            </div>
          )}

          {phase === "ai_error" && (
            <div className="space-y-2 rounded-2xl border-2 border-[#F28C28] bg-[#FFF2DF] p-4">
              <p className="text-[20px] font-bold text-[#1A1F36]">
                {MESSAGES.aiHelpUnavailable[lang]}
              </p>
              {onTellWhatYouSee && (
                <button
                  type="button"
                  onClick={onTellWhatYouSee}
                  aria-label={MESSAGES.tellWhatYouSeeBtn[lang]}
                  className="flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[20px] font-extrabold text-[#1A1F36]"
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
              {llmAvailable && (
                <button
                  type="button"
                  onClick={() => setPhase("ai_preview")}
                  aria-label={MESSAGES.askAiBtn[lang]}
                  className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#2B3A8F] to-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-white shadow-md transition hover:brightness-110"
                >
                  <Sparkles className="h-6 w-6 shrink-0" aria-hidden="true" />
                  <span>{MESSAGES.askAiBtn[lang]}</span>
                </button>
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
                  className="flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl border-2 border-[#2B3A8F] bg-white px-5 py-3 text-[20px] font-extrabold text-[#2B3A8F]"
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
  top: "bg-[#EEF0FF] text-[#2B3A8F]",
  middle: "bg-[#F1F5F9] text-[#334155]",
  bottom: "bg-[#E6FBF7] text-[#065E53]",
};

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
      className="space-y-4 rounded-2xl border-2 border-[#2B3A8F]/30 bg-gradient-to-br from-[#EEF0FF] via-white to-[#FFF1DC] p-4 shadow-sm"
    >
      <p className="text-[22px] leading-snug font-extrabold text-[#2B3A8F]">
        {MESSAGES.askAiPreviewIntro[lang]}
      </p>

      <div className="rounded-xl border-l-8 border-[#F28C28] bg-white px-4 py-3">
        <p className="text-[20px] font-bold text-[#1A1F36]">{question}</p>
      </div>

      <div className="rounded-xl border border-[#2B3A8F]/20 bg-white px-4 py-3">
        <p className="mb-2 text-[16px] font-bold uppercase tracking-wide text-[#475569]">
          {MESSAGES.sendWordsLabel[lang]}
        </p>
        {screenLines.length > 0 ? (
          <ul
            aria-label={MESSAGES.sendWordsLabel[lang]}
            className="max-h-56 space-y-1.5 overflow-y-auto pr-1"
          >
            {screenLines.map((line, idx) => (
              <li
                key={`${line.zone}-${idx}-${line.text}`}
                className="flex items-start gap-2 rounded-lg bg-[#FFF8EE]/70 px-2.5 py-1.5 text-[18px] font-medium text-[#1A1F36]"
              >
                <span
                  className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[13px] font-extrabold ${ZONE_BADGE_STYLES[line.zone]}`}
                >
                  {getZoneLabel(line.zone, lang)}
                </span>
                <span className="break-words">{line.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[18px] font-medium text-[#475569]">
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
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-5 py-3 text-[20px] font-extrabold text-[#1A1F36] shadow disabled:opacity-60"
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
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/35 bg-white px-5 py-3 text-[20px] font-extrabold text-[#2B3A8F] disabled:opacity-60"
        >
          <X className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.teachCancelBtn[lang]}</span>
        </button>
      </div>
    </div>
  );
}
