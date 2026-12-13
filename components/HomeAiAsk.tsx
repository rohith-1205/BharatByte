/** Optional one-tap text answer flow shown only after an unknown Home request. */
"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Check, Keyboard, Mic, Play, RotateCcw, ShieldCheck, Square, X } from "lucide-react";
import { SafetyCard } from "@/components/SafetyCard";
import { detectCommand, COMMAND_PHRASES } from "@/lib/commands";
import { getGuideById } from "@/lib/guides";
import { askHomeAi } from "@/lib/homeAskClient";
import { clearHomeAiConversation, getHomeAiConversation, MAX_HOME_AI_PAIRS, rememberHomeAiPair } from "@/lib/homeAiConversation";
import type { HomeAskPair } from "@/lib/homeAskClient";
import { detectQuestionLang } from "@/lib/questionLang";
import { MESSAGES } from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import { redact } from "@/lib/redact";
import type { SafetyReason } from "@/lib/safety";
import { checkSafety } from "@/lib/safety";
import { isRecognitionSupported, listenOnce, speak } from "@/lib/speech";
import { stopAllAudio } from "@/lib/stopAll";
import type { Lang } from "@/lib/types";

type Phase = "offer" | "preview" | "edit" | "followup" | "answer" | "sending" | "error" | "safety";

interface HomeAiAskProps {
  question: string;
  lang: Lang;
  utteranceLang?: Lang | null;
  llmAvailable: boolean;
  paired: boolean;
  proofMode?: boolean;
  onSelectGuide: (guideId: string) => void;
  onFallbackToHandoff: () => void;
  onExit?: () => void;
}

export function HomeAiAsk({ question: initialQuestion, lang, utteranceLang, llmAvailable, paired, proofMode = false, onSelectGuide, onFallbackToHandoff, onExit }: HomeAiAskProps) {
  const [phase, setPhase] = useState<Phase>("offer");
  const [question, setQuestion] = useState(() => redact(initialQuestion).slice(0, 200));
  const [replyLang, setReplyLang] = useState(() => utteranceLang ?? detectQuestionLang(initialQuestion, lang));
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [listening, setListening] = useState(false);
  const [recognitionLang, setRecognitionLang] = useState<Lang | null>(null);
  const [nextRecognitionLang, setNextRecognitionLang] = useState<Lang | null>(null);
  const [showLanguageChoices, setShowLanguageChoices] = useState(false);
  const [status, setStatus] = useState("");
  const [answer, setAnswer] = useState("");
  // Earlier pairs from this conversation, so a follow-up asked from the big Home mic keeps its context.
  const [history, setHistory] = useState<HomeAskPair[]>(() => getHomeAiConversation());
  const [sentHistory, setSentHistory] = useState<HomeAskPair[]>([]);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [safetyReason, setSafetyReason] = useState<SafetyReason | null>(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    setQuestion(redact(initialQuestion).slice(0, 200));
    setReplyLang(utteranceLang ?? detectQuestionLang(initialQuestion, lang));
    setPhase("offer");
    setHistory(getHomeAiConversation());
    setAnswer("");
    setSafetyReason(null);
  }, [initialQuestion, lang, utteranceLang]);

  function closeSession() {
    stopAllAudio();
    setListening(false);
    clearHomeAiConversation();
    setHistory([]);
    setSentHistory([]);
    setAnswer("");
    setGuideId(null);
    setSafetyReason(null);
    setTyping(false);
    setDraft("");
    setQuestion(redact(initialQuestion).slice(0, 200));
    setReplyLang(utteranceLang ?? detectQuestionLang(initialQuestion, lang));
    setPhase("offer");
    onExit?.();
  }

  function acceptQuestion(raw: string, detectedLang: Lang | null = null) {
    const safe = redact(raw).replace(/\s+/g, " ").trim().slice(0, 200);
    if (!safe) return;
    const norm = normalize(safe);
    const exitAsked = COMMAND_PHRASES.exit.some((phrase) => norm === normalize(phrase));
    const cmd = detectCommand(safe);
    if (exitAsked || cmd === "exit" || cmd === "done" || cmd === "back") {
      closeSession();
      return;
    }
    const risk = checkSafety([...history.flatMap((pair) => [pair.question, pair.answer]), safe].join(" "));
    if (risk.risky) {
      setSafetyReason(risk.reason);
      setPhase("safety");
      return;
    }
    setSafetyReason(null);
    setQuestion(safe);
    setReplyLang(detectQuestionLang(safe, replyLang, detectedLang));
    setPhase("preview");
    setTyping(false);
    setDraft("");
  }

  async function handleMic() {
    if (listening) {
      stopAllAudio();
      setListening(false);
      return;
    }
    if (!isRecognitionSupported()) {
      setTyping(true);
      return;
    }
    stopAllAudio();
    setStatus(MESSAGES.listeningSpeakNow[replyLang]);
    setListening(true);
    const browserLang = nextRecognitionLang ?? recognitionLang ?? replyLang;
    setNextRecognitionLang(null);
    const result = await listenOnce(replyLang, { browserLang }).catch(() => ({ text: "", confidence: 0, detectedLang: null, source: "browser" as const }));
    setListening(false);
    setStatus("");
    if (!result.text.trim()) {
      setShowLanguageChoices(result.source === "browser" || result.reason === "no_speech");
      return;
    }
    setShowLanguageChoices(false);
    if (result.source === "browser") setRecognitionLang(browserLang);
    acceptQuestion(result.text, result.detectedLang ?? null);
  }

  function submitDraft(event: React.FormEvent) {
    event.preventDefault();
    acceptQuestion(draft);
  }

  async function send() {
    if (!question || sendingRef.current) return;
    sendingRef.current = true;
    setPhase("sending");
    setStatus(MESSAGES.homeAiSending[replyLang]);
    const outgoingHistory = history.slice(-MAX_HOME_AI_PAIRS);
    setSentHistory(outgoingHistory);
    try {
      const outcome = await askHomeAi({ question, history: outgoingHistory, lang: replyLang });
      setStatus("");
      if (outcome.kind === "safety") {
        setSafetyReason(outcome.reason);
        setPhase("safety");
        return;
      }
      if (outcome.kind === "unavailable") {
        setPhase("error");
        return;
      }
      setAnswer(outcome.replyText);
      setGuideId(outcome.suggestedGuideId);
      setReplyLang(outcome.replyLang);
      setHistory(rememberHomeAiPair({ question, answer: outcome.replyText }));
      setPhase("answer");
      setStatus(MESSAGES.homeAiAnswerReady[replyLang]);
      void speak(outcome.replyText, outcome.replyLang).catch(() => {});
    } finally {
      sendingRef.current = false;
    }
  }

  if (!llmAvailable) return null;
  const suggestedGuide = guideId ? getGuideById(guideId) : undefined;
  return (
    <section aria-label={MESSAGES.askAiBtn[replyLang]} className="mt-3 space-y-3 rounded-card border border-primary/25 bg-surface p-4 shadow-soft sm:p-5">
      {phase === "offer" && (
        <div className="space-y-3">
          <blockquote className="break-words rounded-control border border-line border-l-4 border-l-primary bg-page px-4 py-3 text-[20px] font-bold text-ink">{question}</blockquote>
          <p className="text-[18px] leading-snug text-muted">{history.length > 0 ? MESSAGES.homeAiFollowupPrivacy[replyLang] : MESSAGES.homeAiPreviewPrivacy[replyLang]}</p>
          <button type="button" onClick={() => void send()} aria-label={MESSAGES.homeAskAiBtn[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-3 rounded-control border border-primary bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover">
            <Bot className="h-6 w-6 shrink-0" aria-hidden="true" /><span>{MESSAGES.homeAskAiBtn[replyLang]}</span>
          </button>
        </div>
      )}

      {(phase === "preview" || phase === "edit" || phase === "sending") && (
        <div className="space-y-3">
          <h3 className="text-[24px] font-bold text-primary">{MESSAGES.homeAiPreviewTitle[replyLang]}</h3>
          {phase === "edit" ? (
            <form onSubmit={submitDraft} className="space-y-3">
              <label htmlFor="home-ai-edit" className="sr-only">{MESSAGES.typeInsteadPlaceholder[replyLang]}</label>
              <textarea id="home-ai-edit" value={draft || question} onChange={(event) => setDraft(event.target.value)} maxLength={200} className="min-h-28 w-full rounded-control border border-line bg-page p-3 text-[20px] text-ink" />
              <button type="submit" aria-label={MESSAGES.useQuestionBtn[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white"><Check className="h-6 w-6" aria-hidden="true" />{MESSAGES.useQuestionBtn[replyLang]}</button>
              <button type="button" onClick={() => { setDraft(""); setPhase("preview"); }} aria-label={MESSAGES.homeAiCancelBtn[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary"><X className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiCancelBtn[replyLang]}</button>
            </form>
          ) : <blockquote className="break-words rounded-control border border-line border-l-4 border-l-primary bg-page px-4 py-3 text-[20px] font-bold text-ink">{question}</blockquote>}
          <p className="text-[18px] leading-snug text-muted">{history.length > 0 ? MESSAGES.homeAiFollowupPrivacy[replyLang] : MESSAGES.homeAiPreviewPrivacy[replyLang]}</p>
          {history.length > 0 && <p className="text-[18px] text-muted">{MESSAGES.homeAiHistoryIncluded[replyLang].replace("{count}", String(history.length))}</p>}
          <div aria-live="polite" className="min-h-6 text-[16px] text-muted">{phase === "sending" ? status : ""}</div>
          {phase !== "edit" && <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" disabled={phase === "sending"} onClick={() => void send()} aria-label={MESSAGES.homeAskAiBtn[replyLang]} className="inline-flex min-h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white disabled:opacity-60 sm:basis-40"><Bot className="h-6 w-6 shrink-0" aria-hidden="true" />{MESSAGES.homeAskAiBtn[replyLang]}</button>
            <button type="button" disabled={phase === "sending"} onClick={() => { setDraft(question); setPhase("edit"); }} aria-label={MESSAGES.homeAiEditBtn[replyLang]} className="inline-flex min-h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-control border border-primary/30 bg-surface px-4 py-3 text-[20px] font-bold text-primary sm:basis-40"><Keyboard className="h-6 w-6 shrink-0" aria-hidden="true" />{MESSAGES.homeAiEditBtn[replyLang]}</button>
            <button type="button" disabled={phase === "sending"} onClick={() => setPhase("offer")} aria-label={MESSAGES.homeAiCancelBtn[replyLang]} className="inline-flex min-h-[60px] min-w-0 flex-1 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary sm:basis-40"><X className="h-6 w-6 shrink-0" aria-hidden="true" />{MESSAGES.homeAiCancelBtn[replyLang]}</button>
          </div>}
        </div>
      )}

      {phase === "safety" && <SafetyCard inline lang={replyLang} reason={safetyReason} paired={paired} onContinue={closeSession} onFallbackToHandoff={onFallbackToHandoff} />}

      {phase === "error" && <div className="space-y-3"><div className="rounded-control border border-warning/30 bg-warning-soft p-4 text-[20px] font-bold text-ink">{MESSAGES.homeAiUnavailable[replyLang]}</div><button type="button" onClick={() => setPhase("preview")} aria-label={MESSAGES.tryAgainBtn[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white"><RotateCcw className="h-6 w-6" aria-hidden="true" />{MESSAGES.tryAgainBtn[replyLang]}</button><button type="button" onClick={closeSession} aria-label={MESSAGES.homeAiClose[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary"><X className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiClose[replyLang]}</button></div>}

      {phase === "answer" && (
        <div className="space-y-3">
          <div className="rounded-card border border-line border-l-4 border-l-primary bg-surface p-4">
            <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-[16px] font-bold text-primary">{MESSAGES.aiSuggestionLabel[replyLang]}</span>
            <p className="mt-2 whitespace-pre-wrap text-[20px] leading-snug text-ink">{answer}</p>
            <div className="mt-3 flex items-start gap-2 border-t border-line pt-3"><ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-success" aria-hidden="true" /><p className="text-[18px] text-muted">{MESSAGES.homeAiPrivacyReceipt[replyLang]}</p></div>
          </div>
          {suggestedGuide && <button type="button" onClick={() => { closeSession(); onSelectGuide(suggestedGuide.guide_id); }} aria-label={MESSAGES.homeAiStartGuide[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white"><Play className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiStartGuide[replyLang]} · {suggestedGuide.title[replyLang] ?? suggestedGuide.title.en}</button>}
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button type="button" onClick={() => { setQuestion(""); setDraft(""); setTyping(false); setStatus(""); setPhase("followup"); }} aria-label={MESSAGES.homeAiAskAnother[replyLang]} className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white"><Mic className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiAskAnother[replyLang]}</button>
            <button type="button" onClick={closeSession} aria-label={MESSAGES.homeAiClose[replyLang]} className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary"><X className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiClose[replyLang]}</button>
          </div>
          <div aria-live="polite" className="min-h-5 text-[16px] text-muted">{status === MESSAGES.homeAiAnswerReady[replyLang] ? status : ""}</div>
          {proofMode && sentHistory.length > 0 && <details className="rounded-control border border-line bg-page p-3"><summary className="cursor-pointer text-[16px] font-bold text-primary">{MESSAGES.homeAiProofMode[replyLang].replace("{count}", String(sentHistory.length))}</summary><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[12px] text-ink">{JSON.stringify({ question, history: sentHistory, lang: replyLang }, null, 2)}</pre></details>}
        </div>
      )}

      {phase === "followup" && (
        <div className="space-y-3">
          <p className="text-[20px] font-bold text-ink">{MESSAGES.homeAiAskAnother[replyLang]}</p>
          <p className="break-words rounded-control border border-line bg-page px-4 py-3 text-[18px] text-muted">
            {MESSAGES.homeAiFollowupContext[replyLang].replace(
              "{question}",
              history[0]?.question ?? redact(initialQuestion).slice(0, 200)
            )}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => void handleMic()} aria-label={listening ? MESSAGES.listeningSpeakNow[replyLang] : MESSAGES.askAboutScreenMicLabel[replyLang]} className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white">{listening ? <Square className="h-6 w-6" aria-hidden="true" /> : <Mic className="h-6 w-6" aria-hidden="true" />}{MESSAGES.askAboutScreenMicLabel[replyLang]}</button>
            <button type="button" onClick={() => setTyping((value) => !value)} aria-label={MESSAGES.typeInsteadBtn[replyLang]} className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary"><Keyboard className="h-6 w-6" aria-hidden="true" />{MESSAGES.typeInsteadBtn[replyLang]}</button>
          </div>
          {typing && <form onSubmit={submitDraft} className="space-y-2"><input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={200} aria-label={MESSAGES.typeInsteadPlaceholder[replyLang]} placeholder={MESSAGES.typeInsteadPlaceholder[replyLang]} className="min-h-[60px] w-full rounded-control border border-line bg-page px-4 py-3 text-[20px] text-ink" /><button type="submit" aria-label={MESSAGES.useQuestionBtn[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-3 text-[20px] font-bold text-white"><Check className="h-6 w-6" aria-hidden="true" />{MESSAGES.useQuestionBtn[replyLang]}</button></form>}
          {status && <p className="text-[18px] text-muted">{status}</p>}
          {showLanguageChoices && <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-control border border-line bg-page px-3 py-2">
            <span className="text-[16px] font-bold text-ink">{MESSAGES.speakInLabel[replyLang]}</span>
            {([['en', MESSAGES.speechLanguageEnglish[replyLang]], ['ta', MESSAGES.speechLanguageTamil[replyLang]], ['hi', MESSAGES.speechLanguageHindi[replyLang]]] as const).map(([choice, label]) => <button key={choice} type="button" onClick={() => setNextRecognitionLang(choice)} className="min-h-12 rounded-control border border-primary/30 px-3 py-1 text-[16px] font-bold text-primary" aria-label={`${MESSAGES.speakInLabel[replyLang]} ${label}`}>{label}</button>)}
          </div>}
          <button type="button" onClick={closeSession} aria-label={MESSAGES.homeAiClose[replyLang]} className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary"><X className="h-6 w-6" aria-hidden="true" />{MESSAGES.homeAiClose[replyLang]}</button>
        </div>
      )}
    </section>
  );
}
