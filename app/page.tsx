/**
 * BharatByte Main Page.
 * Coordinates Onboarding, Settings, KeyBanner, PhoneFrame, HelperBubble, BottomSheet,
 * SafetyCard, FamilyHandoff, SuccessCard, DemoPanel, TranscriptPanel, failure fallbacks,
 * 20-second silence encouragement, lib/engine, and lib/speech.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  ClipboardList,
  Globe,
  Info,
  MicOff,
  Play,
  Settings as SettingsIcon,
  Sparkles,
  Square,
} from "lucide-react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { BharatByteMark } from "@/components/BharatByteMark";
import { BottomSheet } from "@/components/BottomSheet";
import { DemoPanel } from "@/components/DemoPanel";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { FeatureChips, type ActiveFeatureId } from "@/components/FeatureChips";
import { HelperBubble } from "@/components/HelperBubble";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksFooter } from "@/components/HowItWorksFooter";
import { KeyBanner } from "@/components/KeyBanner";
import { Onboarding } from "@/components/Onboarding";
import { PhoneFrame } from "@/components/PhoneFrame";
import { PilotConsent } from "@/components/PilotConsent";
import { SafetyCard } from "@/components/SafetyCard";
import { Settings } from "@/components/Settings";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import {
  TranscriptPanel,
  type TranscriptEntry,
  type TurnTrace,
} from "@/components/TranscriptPanel";
import { detectCommand } from "@/lib/commands";
import { DEMO_PAUSE_MS, DEMO_SCENARIOS, type DemoScenario } from "@/lib/demo";
import {
  createInitialState,
  handleUtterance,
  handleUtteranceWithAssist,
  type EngineResult,
  type EngineState,
  type ReplyKind,
} from "@/lib/engine";
import { requestLlmInterpretation } from "@/lib/interpretClient";
import {
  getGuideById,
  swiggyChangeAddressGuide,
} from "@/lib/guides";
import { APP_DISPLAY_NAMES, SCREEN_NAMES } from "@/lib/messages";
import {
  createPilotSession,
  recordPilotTurn,
  savePilotSession,
  type PilotSession,
} from "@/lib/pilot";
import {
  DEFAULT_PREFS,
  loadPrefs,
  savePrefs,
  type UserPrefs,
} from "@/lib/prefs";
import { redact } from "@/lib/redact";
import type { SafetyReason } from "@/lib/safety";
import {
  isRecognitionSupported,
  listenOnce,
  speak,
  stopAllSpeech,
} from "@/lib/speech";
import type { Lang, LocalText, ScreenName } from "@/lib/types";

const IDLE_PROMPT: LocalText = {
  en: "Tap the mic and ask about Swiggy address, WhatsApp video call, or Uber.",
  ta: "தொடங்க மைக்கைத் தட்டி Swiggy முகவரி, WhatsApp வீடியோ கால் அல்லது Uber பற்றிச் சொல்லுங்கள்.",
  hi: "शुरू करने के लिए माइक दबाएँ और Swiggy पता, WhatsApp वीडियो कॉल या Uber के बारे में बोलें।",
};

const SILENCE_NUDGE: LocalText = {
  en: "Take your time. Say 'repeat' to hear the step again.",
  ta: "அவசரமில்லை, நிதானமாகச் செய்யுங்கள். மீண்டும் கேட்க 'repeat' என்று சொல்லுங்கள்.",
  hi: "कोई जल्दी नहीं है, आराम से करें। दोबारा सुनने के लिए 'repeat' बोलें।",
};

const LANGUAGE_NAME: Record<Lang, string> = {
  en: "English",
  ta: "Tamil",
  hi: "Hindi",
};

const LANGUAGE_OPTIONS: Array<{ code: Lang; label: string }> = [
  { code: "en", label: "English" },
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिन्दी" },
];

const SILENCE_TIMEOUT_MS = 20_000;

const SHORT_GUIDE_TITLE: Record<string, string> = {
  swiggy_change_address: "Change address",
  whatsapp_video_call: "Video call",
  uber_book_ride: "Book ride",
};

const STORY_SPEAKER_LABEL: Record<DemoScenario["id"], string> = {
  tamil: "Kamala said",
  hindi: "Ramesh said",
  mixed_english: "User said",
  scam: "Kamala said",
  whatsapp_ta: "Kamala said",
  uber_hi: "Ramesh said",
};

export default function HomePage() {
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [hydrated, setHydrated] = useState(false);
  const [sarvamConnected, setSarvamConnected] = useState(false);
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [visionAvailable, setVisionAvailable] = useState(false);
  const [modeInfoOpen, setModeInfoOpen] = useState(false);
  const [isReadingScreenshot, setIsReadingScreenshot] = useState(false);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pilotSession, setPilotSession] = useState<PilotSession | null>(null);
  const [pilotConsentOpen, setPilotConsentOpen] = useState(false);

  const [engineState, setEngineState] = useState<EngineState>(() =>
    createInitialState("en")
  );
  const [safetyReason, setSafetyReason] = useState<SafetyReason | null>(null);
  const [lastReplyKind, setLastReplyKind] = useState<ReplyKind | null>(null);
  const [uiScreen, setUiScreen] = useState<ScreenName>("phone_home");
  const [highlightTarget, setHighlightTarget] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hasOpenedBubble, setHasOpenedBubble] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [demoProgress, setDemoProgress] = useState({ current: 0, total: 0 });

  const [speechSupported, setSpeechSupported] = useState(true);
  const [micDenied, setMicDenied] = useState(false);
  const [usingBrowserVoice, setUsingBrowserVoice] = useState(false);
  const [missingVoiceLang, setMissingVoiceLang] = useState<Lang | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [displayText, setDisplayText] = useState<string>(IDLE_PROMPT.en);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [activityTick, setActivityTick] = useState(0);

  const entryCounter = useRef(0);
  const demoRunIdRef = useRef(0);
  const phoneSectionRef = useRef<HTMLDivElement | null>(null);
  const demoSectionRef = useRef<HTMLDivElement | null>(null);

  // Restore saved preferences, check recognition support, and inspect /api/status.
  useEffect(() => {
    const saved = loadPrefs();
    setPrefs(saved);
    setEngineState((prev) => ({ ...prev, lang: saved.lang }));
    setDisplayText(IDLE_PROMPT[saved.lang]);
    if (saved.pilotMode) {
      setPilotConsentOpen(true);
    }
    setHydrated(true);

    const supported = isRecognitionSupported();
    setSpeechSupported(supported);
    if (!supported) {
      setShowTextFallback(true);
    }

    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sarvam?: boolean; llm?: boolean; vision?: boolean } | null) => {
        setSarvamConnected(Boolean(data?.sarvam));
        setLlmAvailable(Boolean(data?.llm));
        setVisionAvailable(Boolean(data?.llm && data?.vision));
      })
      .catch(() => {
        setSarvamConnected(false);
        setLlmAvailable(false);
        setVisionAvailable(false);
      });

    return () => {
      demoRunIdRef.current += 1;
      stopAllSpeech();
    };
  }, []);

  const nextEntryId = useCallback((): string => {
    entryCounter.current += 1;
    return `entry-${entryCounter.current}`;
  }, []);

  const speakWithVoiceCheck = useCallback(
    async (text: string, lang: Lang, forceDemoAudio = false) => {
      setMissingVoiceLang(null);
      await speak(text, lang, {
        preferDemoAudio: forceDemoAudio || prefs.demoMode,
        onMissingVoice: () => {
          setMissingVoiceLang(lang);
        },
        onSarvamSessionFallback: () => {
          setUsingBrowserVoice(true);
        },
      });
    },
    [prefs.demoMode]
  );

  // Sync accessible 1.25x text-scale attribute on <html> whenever largerText changes.
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute(
        "data-larger-text",
        prefs.largerText ? "true" : "false"
      );
    }
  }, [prefs.largerText]);

  // Gently encourage the user if silent for 20 seconds while guiding (paused during demo playback).
  useEffect(() => {
    if (
      engineState.mode !== "guiding" ||
      isListening ||
      activeDemoId !== null
    ) {
      return;
    }

    const timer = setTimeout(() => {
      const nudgeText = SILENCE_NUDGE[engineState.lang];
      setDisplayText(nudgeText);
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: nudgeText,
          lang: engineState.lang,
        },
      ]);
      void speakWithVoiceCheck(nudgeText, engineState.lang);
    }, SILENCE_TIMEOUT_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [
    engineState.mode,
    engineState.stepIndex,
    engineState.lang,
    isListening,
    activeDemoId,
    activityTick,
    nextEntryId,
    speakWithVoiceCheck,
  ]);

  function stopDemoPlayback() {
    demoRunIdRef.current += 1;
    setActiveDemoId(null);
    setDemoProgress({ current: 0, total: 0 });
    stopAllSpeech();
  }

  function applyLanguage(lang: Lang) {
    stopDemoPlayback();
    setIsListening(false);
    setMissingVoiceLang(null);
    setActivityTick((n) => n + 1);
    setEngineState((prev) => ({ ...prev, lang }));

    setPrefs((prev) => {
      const nextPrefs = { ...prev, lang };
      savePrefs(nextPrefs);
      return nextPrefs;
    });

    if (engineState.mode === "idle") {
      setDisplayText(IDLE_PROMPT[lang]);
    } else if (engineState.mode === "guiding") {
      const active =
        getGuideById(engineState.guideId) ?? swiggyChangeAddressGuide;
      const step = active.steps[engineState.stepIndex];
      if (step) setDisplayText(step.instruction_text[lang]);
    }
  }

  function buildTurnTrace(
    prevState: EngineState,
    result: EngineResult,
    safeUserText: string
  ): TurnTrace {
    const heardRedacted = safeUserText || "(silence / low confidence)";
    const safetyStatus =
      result.state.mode === "safety"
        ? `triggered (${result.safetyReason ?? "risk"})`
        : "passed";

    let matchedLabel: string = result.reply.kind;
    if (result.state.mode === "safety") {
      matchedLabel = `safety rule (${result.safetyReason ?? "scam"})`;
    } else {
      const cmd = detectCommand(safeUserText);
      if (cmd) {
        matchedLabel = `command '${cmd}'`;
      } else if (
        prevState.mode === "idle" &&
        result.state.mode === "guiding" &&
        result.state.guideId
      ) {
        matchedLabel = `guide '${result.state.guideId}'`;
      } else if (
        (prevState.mode === "awaiting_screen" ||
          result.reply.kind === "confirm") &&
        result.state.mode === "guiding"
      ) {
        const matchedStep =
          getGuideById(result.state.guideId)?.steps[result.state.stepIndex];
        matchedLabel = `matched step: ${matchedStep ? SCREEN_NAMES[matchedStep.screen].en : "step"}`;
      } else if (result.reply.kind === "clarify") {
        matchedLabel = "clarify question";
      }
    }

    return {
      heardRedacted,
      safetyStatus,
      matchedLabel,
      source: result.usedAiAssist ? "AI assist" : "rules",
    };
  }

  function applyEngineResult(
    prevState: EngineState,
    result: EngineResult,
    rawText: string,
    isDemo: boolean,
    speakerLabel?: string
  ) {
    const safeUserText = redact(rawText).trim();
    const trace = buildTurnTrace(prevState, result, safeUserText);

    setEngineState(result.state);
    setSafetyReason(result.safetyReason ?? null);
    setLastReplyKind(result.reply.kind);
    setHighlightTarget(result.highlightTarget);
    if (result.screen) {
      setUiScreen(result.screen as ScreenName);
    }
    if (
      result.state.mode === "safety" ||
      result.state.mode === "handoff" ||
      result.state.mode === "done"
    ) {
      setSheetOpen(true);
    }
    setShowTextFallback((prev) => prev || result.showTextFallback);
    setDisplayText(result.reply.text);

    setEntries((prev) => {
      const next = [...prev];
      if (safeUserText) {
        next.push({
          id: nextEntryId(),
          speaker: "user",
          speakerLabel: speakerLabel ?? "You said",
          text: isDemo ? `(demo) user said: ${safeUserText}` : safeUserText,
          lang: result.state.lang,
        });
      }
      next.push({
        id: nextEntryId(),
        speaker: "assistant",
        text: result.reply.text,
        lang: result.reply.lang,
        replyKind: result.reply.kind,
        usedAiAssist: result.usedAiAssist,
        trace,
      });
      return next;
    });
  }

  async function processUtterance(
    rawText: string,
    confidence: number,
    detectedLang: Lang | null = null,
    usedTextFallback = false
  ) {
    setActivityTick((n) => n + 1);
    const prevState = engineState;
    const prevMode = engineState.mode;
    const result = await handleUtteranceWithAssist(
      engineState,
      rawText,
      confidence,
      detectedLang,
      requestLlmInterpretation
    );
    if (result.state.lang !== prefs.lang) {
      const nextPrefs = { ...prefs, lang: result.state.lang };
      setPrefs(nextPrefs);
      savePrefs(nextPrefs);
    }
    applyEngineResult(prevState, result, rawText, false, "You said");

    if (pilotSession) {
      const command = detectCommand(redact(rawText));
      const updated = recordPilotTurn(
        pilotSession,
        prevMode,
        result,
        command,
        usedTextFallback
      );
      setPilotSession(updated);
      savePilotSession(updated);
    }

    await speakWithVoiceCheck(result.reply.text, result.reply.lang);
  }

  async function playDemoScenario(scenario: DemoScenario) {
    stopAllSpeech();
    demoRunIdRef.current += 1;
    const runId = demoRunIdRef.current;

    let currentState = createInitialState(scenario.lang);
    setEngineState(currentState);
    setSafetyReason(null);
    setLastReplyKind(null);
    setUiScreen("phone_home");
    setHighlightTarget(null);
    setHasOpenedBubble(true);
    setSheetOpen(true);
    setActiveDemoId(scenario.id);
    setDemoProgress({ current: 0, total: scenario.utterances.length });
    setDisplayText(IDLE_PROMPT[scenario.lang]);

    for (let i = 0; i < scenario.utterances.length; i += 1) {
      if (demoRunIdRef.current !== runId) return;

      const prevState = currentState;
      const utterance = scenario.utterances[i];
      const result = handleUtterance(currentState, utterance, 1.0);
      currentState = result.state;
      setDemoProgress({ current: i + 1, total: scenario.utterances.length });
      applyEngineResult(
        prevState,
        result,
        utterance,
        true,
        STORY_SPEAKER_LABEL[scenario.id]
      );

      await speakWithVoiceCheck(result.reply.text, result.reply.lang, true);

      if (demoRunIdRef.current !== runId) return;

      if (i < scenario.utterances.length - 1) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, DEMO_PAUSE_MS);
        });
      }
    }

    if (demoRunIdRef.current === runId) {
      setActiveDemoId(null);
      setDemoProgress({ current: 0, total: 0 });
    }
  }

  function handleTryDemoClick() {
    const nextPrefs = { ...prefs, demoMode: true };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
    demoSectionRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
  }

  function handleWatchKamala() {
    const nextPrefs = { ...prefs, demoMode: true };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
    phoneSectionRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
    const kamalaScenario = DEMO_SCENARIOS[0];
    if (kamalaScenario) {
      void playDemoScenario(kamalaScenario);
    }
  }

  function handleTryVoice() {
    stopDemoPlayback();
    setHasOpenedBubble(true);
    setSheetOpen(true);
    phoneSectionRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
  }

  function handlePilotAgree() {
    const session = createPilotSession(prefs.lang);
    savePilotSession(session);
    setPilotSession(session);
    setPilotConsentOpen(false);
  }

  function handlePilotDecline() {
    const nextPrefs = { ...prefs, pilotMode: false };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
    setPilotConsentOpen(false);
  }

  function stopPilotSession() {
    if (pilotSession) {
      const ended: PilotSession = {
        ...pilotSession,
        endTime: new Date().toISOString(),
      };
      savePilotSession(ended);
    }
    setPilotSession(null);
    const nextPrefs = { ...prefs, pilotMode: false };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
  }

  async function handleMicTap() {
    stopDemoPlayback();
    setActivityTick((n) => n + 1);
    if (isListening) {
      stopAllSpeech();
      setIsListening(false);
      return;
    }

    if (!speechSupported && !sarvamConnected) {
      setShowTextFallback(true);
      return;
    }

    stopAllSpeech();
    setMicDenied(false);
    setIsListening(true);

    let denied = false;
    const { text, confidence, detectedLang } = await listenOnce(
      engineState.lang,
      {
        onPermissionDenied: () => {
          denied = true;
          setMicDenied(true);
          setShowTextFallback(true);
        },
        onSarvamSessionFallback: () => {
          setUsingBrowserVoice(true);
        },
      }
    );
    setIsListening(false);

    if (denied) {
      return;
    }

    await processUtterance(text, confidence, detectedLang ?? null);
  }

  function handlePause() {
    stopDemoPlayback();
    setIsListening(false);
    setActivityTick((n) => n + 1);
  }

  async function handleShareScreenshot(file: File) {
    setScreenshotError(null);
    setIsReadingScreenshot(true);

    try {
      const formData = new FormData();
      formData.append("image", file, file.name);

      const response = await fetch("/api/vision", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        setScreenshotError(
          "Could not read that screenshot. Please tell me one or two button names."
        );
        return;
      }

      const data = (await response.json()) as { visible_words?: string[] };
      const words = Array.isArray(data.visible_words) ? data.visible_words : [];
      const joined = words.join(" ").trim();
      if (!joined) {
        setScreenshotError(
          "No clear button words found. Please tell me what you see."
        );
        return;
      }

      await processUtterance(joined, 1.0);
    } catch {
      setScreenshotError(
        "Could not read that screenshot. Please tell me one or two button names."
      );
    } finally {
      setIsReadingScreenshot(false);
    }
  }

  function returnToCurrentGuideStep() {
    const active = getGuideById(engineState.guideId) ?? swiggyChangeAddressGuide;
    const step = active.steps[engineState.stepIndex] ?? active.steps[0];
    setEngineState((prev) => ({
      ...prev,
      mode: "guiding",
      mismatchCount: 0,
    }));
    setSafetyReason(null);
    setLastReplyKind("instruction");
    setUiScreen(step.screen);
    setHighlightTarget(step.target);
    setDisplayText(step.instruction_text[engineState.lang]);
    setActivityTick((n) => n + 1);
  }

  function handleRestart() {
    stopDemoPlayback();
    setEngineState(createInitialState(prefs.lang));
    setSafetyReason(null);
    setLastReplyKind(null);
    setUiScreen("phone_home");
    setHighlightTarget(null);
    setDisplayText(IDLE_PROMPT[prefs.lang]);
    setActivityTick((n) => n + 1);
  }

  const activeGuide =
    getGuideById(engineState.guideId) ?? swiggyChangeAddressGuide;
  const currentStep =
    activeGuide.steps[engineState.stepIndex] ?? activeGuide.steps[0];

  const activeFeature: ActiveFeatureId =
    engineState.mode === "safety"
      ? "safety"
      : engineState.mode === "handoff"
        ? "family"
        : engineState.mode === "awaiting_screen" || lastReplyKind === "confirm"
          ? "see"
          : engineState.mode === "guiding"
            ? "guide"
            : null;

  const activeAppName = APP_DISPLAY_NAMES[activeGuide.app_id] ?? "App";
  const shortTask = SHORT_GUIDE_TITLE[activeGuide.guide_id] ?? "Guide";
  const phoneContextLabel =
    engineState.mode === "idle"
      ? "Ready to help"
      : engineState.mode === "safety"
        ? "Safety check · Scam warning"
        : engineState.mode === "handoff"
          ? `${activeAppName} · Family handoff`
          : engineState.mode === "done"
            ? `${activeAppName} · Completed`
            : `${activeAppName} · ${shortTask} · Step ${engineState.stepIndex + 1} of ${activeGuide.steps.length}`;

  const missingVoiceNote = missingVoiceLang
    ? `Showing text because this device has no ${LANGUAGE_NAME[missingVoiceLang]} voice`
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-cream text-[#1A1F36]">
      {hydrated && !prefs.onboarded && (
        <Onboarding
          initialPrefs={prefs}
          onComplete={(updated) => {
            setPrefs(updated);
            setEngineState((prev) => ({ ...prev, lang: updated.lang }));
            setDisplayText(IDLE_PROMPT[updated.lang]);
          }}
        />
      )}

      {settingsOpen && (
        <Settings
          isOpen={settingsOpen}
          prefs={prefs}
          sarvamConnected={sarvamConnected}
          onSave={(updated) => {
            setPrefs(updated);
            if (!updated.demoMode) {
              stopDemoPlayback();
            }
            if (updated.pilotMode && !pilotSession) {
              setPilotConsentOpen(true);
            } else if (!updated.pilotMode && pilotSession) {
              const ended: PilotSession = {
                ...pilotSession,
                endTime: new Date().toISOString(),
              };
              savePilotSession(ended);
              setPilotSession(null);
            }
            applyLanguage(updated.lang);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <PilotConsent
        isOpen={pilotConsentOpen}
        lang={prefs.lang}
        onAgree={handlePilotAgree}
        onDecline={handlePilotDecline}
      />

      <header className="bg-white/95 shadow-sm">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <BharatByteMark className="h-11 w-11 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="type-section tracking-tight text-indigo">
                  BharatByte
                </h1>
                <button
                  type="button"
                  onClick={() => setModeInfoOpen((prev) => !prev)}
                  aria-expanded={modeInfoOpen}
                  aria-label="Voice and AI mode status"
                  className="type-chip inline-flex min-h-[44px] items-center gap-2 rounded-full border border-teal/50 bg-teal/10 px-3.5 py-1 font-extrabold text-[#062B27] transition hover:border-teal"
                >
                  <span>
                    {sarvamConnected
                      ? "Sarvam voice connected"
                      : "Free browser voice"}
                  </span>
                  {llmAvailable && (
                    <span className="type-meta inline-flex items-center gap-1 rounded-full bg-indigo px-2.5 py-0.5 font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>AI assist on</span>
                    </span>
                  )}
                </button>
              </div>
              <p className="type-body font-semibold text-[#0A6E62]">
                Fewer &apos;How do I do this?&apos; calls. More &apos;How are
                you?&apos; calls.
              </p>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Choose language"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = engineState.lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => applyLanguage(opt.code)}
                  aria-pressed={active}
                  className={`type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl border px-4 py-2 font-bold transition ${
                    active
                      ? "border-indigo bg-indigo text-white shadow-sm"
                      : "border-[#E5DAC5] bg-cream text-[#1A1F36] hover:border-indigo"
                  }`}
                >
                  <Globe className="h-5 w-5" aria-hidden="true" />
                  <span>{opt.label}</span>
                  {active && <Check className="h-5 w-5" aria-hidden="true" />}
                </button>
              );
            })}

            {!prefs.demoMode && (
              <button
                type="button"
                onClick={handleTryDemoClick}
                className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-saffron px-4 py-2 font-extrabold text-[#1A1F36] shadow-sm"
              >
                <Play className="h-5 w-5" aria-hidden="true" />
                <span>Try demo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="type-body inline-flex min-h-[56px] items-center gap-2 rounded-2xl border border-[#E5DAC5] bg-white px-4 py-2 font-bold text-indigo hover:border-indigo"
            >
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-6">
          {modeInfoOpen && (
            <div
              role="status"
              className="type-chip mx-auto mb-3 max-w-[1200px] rounded-[16px] border border-[#E5DAC5] bg-cream px-4 py-3 font-semibold text-[#1A1F36]"
            >
              <p>
                <strong>Keyless mode:</strong> Runs out of the box with zero API
                keys using browser speech and deterministic code rules.
              </p>
              <p>
                <strong>Enhanced mode:</strong> Optional{" "}
                <code>SARVAM_API_KEY</code> upgrades Indian-language speech, and
                optional <code>LLM_API_KEY</code> helps classify unclear
                phrasing or screen photos—never deciding safety or steps.
              </p>
            </div>
          )}

          <KeyBanner
            visible={!sarvamConnected && !bannerDismissed}
            onDismiss={() => setBannerDismissed(true)}
          />

          {usingBrowserVoice && (
            <div
              role="status"
              className="type-body mx-auto mb-3 max-w-[1200px] rounded-[16px] border border-[#E5DAC5] bg-white px-4 py-2 font-bold text-indigo shadow-sm"
            >
              Using browser voice
            </div>
          )}
        </div>

        {/* Subtle saffron-to-teal gradient ribbon under the header */}
        <div
          aria-hidden="true"
          className="mt-2 h-[3px] w-full bg-gradient-to-r from-saffron via-[#F28C28] to-teal"
        />
      </header>

      <HeroSection
        onWatchKamala={handleWatchKamala}
        onTryVoice={handleTryVoice}
      />

      <main className="mx-auto grid max-w-[1200px] grid-cols-1 items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12">
        <div
          ref={phoneSectionRef}
          className="order-1 w-full space-y-4 lg:order-none lg:col-span-5 lg:col-start-1 lg:row-start-1 lg:row-span-4"
        >
          <PhoneFrame
            screen={uiScreen}
            highlightTarget={highlightTarget}
            contextLabel={phoneContextLabel}
            onScreenChange={(nextScreen) => {
              // Tapping inside the simulated app updates only the visual screen;
              // the guided spoken step advances when the user says "done".
              setUiScreen(nextScreen);
            }}
            overlay={(containerRef) => (
              <>
                {!sheetOpen && (
                  <HelperBubble
                    constraintsRef={containerRef}
                    showTooltip={!hasOpenedBubble}
                    onOpen={() => {
                      setHasOpenedBubble(true);
                      setSheetOpen(true);
                    }}
                  />
                )}

                <BottomSheet
                  isOpen={sheetOpen}
                  mode={engineState.mode}
                  lang={engineState.lang}
                  stepIndex={engineState.stepIndex}
                  totalSteps={activeGuide.steps.length}
                  instructionText={displayText}
                  isListening={isListening}
                  showTextFallback={showTextFallback}
                  missingVoiceNote={missingVoiceNote}
                  visionAvailable={visionAvailable}
                  isReadingScreenshot={isReadingScreenshot}
                  screenshotError={screenshotError}
                  onShareScreenshot={(file) => void handleShareScreenshot(file)}
                  onCollapse={() => setSheetOpen(false)}
                  onMicTap={() => void handleMicTap()}
                  onDone={() => void processUtterance("done", 1.0)}
                  onRepeat={() => void processUtterance("repeat", 1.0)}
                  onPause={handlePause}
                  onHelp={() => void processUtterance("help me", 1.0)}
                  onSubmitText={(text) =>
                    void processUtterance(text, 1.0, null, true)
                  }
                />

                <AnimatePresence>
                  {engineState.mode === "safety" && (
                    <SafetyCard
                      lang={engineState.lang}
                      reason={safetyReason}
                      onContinue={returnToCurrentGuideStep}
                    />
                  )}

                  {engineState.mode === "handoff" && (
                    <FamilyHandoff
                      lang={engineState.lang}
                      appName={APP_DISPLAY_NAMES[activeGuide.app_id] ?? "Swiggy"}
                      stepName={
                        SCREEN_NAMES[currentStep.screen][engineState.lang]
                      }
                      contactName={prefs.contactName}
                      contactPhone={prefs.contactPhone}
                      contactConsent={prefs.contactConsent}
                      onCancel={returnToCurrentGuideStep}
                      onOpenSettings={() => setSettingsOpen(true)}
                    />
                  )}

                  {engineState.mode === "done" && (
                    <SuccessCard onRestart={handleRestart} />
                  )}
                </AnimatePresence>
              </>
            )}
          />

          {!speechSupported && (
            <section
              aria-label="Browser voice notice"
              className="space-y-3 rounded-3xl border-2 border-saffron bg-white p-5 shadow"
            >
              <div className="flex items-start gap-3">
                <Info
                  className="mt-1 h-7 w-7 shrink-0 text-indigo"
                  aria-hidden="true"
                />
                <p className="text-[20px] font-bold text-[#1A1F36]">
                  Voice works best in Google Chrome. You can still type below.
                </p>
              </div>
              {!sheetOpen && (
                <TextFallbackBar
                  inputId="browser-fallback-input"
                  onSubmitText={(text) =>
                    void processUtterance(text, 1.0, null, true)
                  }
                  onDone={() => void processUtterance("done", 1.0)}
                  onRepeat={() => void processUtterance("repeat", 1.0)}
                  onHelp={() => void processUtterance("help me", 1.0)}
                />
              )}
            </section>
          )}

          {micDenied && (
            <section
              aria-label="Microphone permission help"
              className="space-y-3 rounded-3xl border-2 border-saffron bg-white p-5 shadow"
            >
              <div className="flex items-start gap-3">
                <MicOff
                  className="mt-1 h-7 w-7 shrink-0 text-indigo"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-[18px]">
                  <p className="font-extrabold text-indigo">
                    Microphone access is turned off
                  </p>
                  <p className="font-medium text-[#1A1F36]">
                    To turn it on, tap the lock or microphone icon next to the
                    website address at the top of your browser, choose{" "}
                    <strong>Allow</strong> for Microphone, and try again — or
                    type below.
                  </p>
                </div>
              </div>
              {!sheetOpen && (
                <TextFallbackBar
                  inputId="mic-denied-fallback-input"
                  onSubmitText={(text) =>
                    void processUtterance(text, 1.0, null, true)
                  }
                  onDone={() => void processUtterance("done", 1.0)}
                  onRepeat={() => void processUtterance("repeat", 1.0)}
                  onHelp={() => void processUtterance("help me", 1.0)}
                />
              )}
            </section>
          )}

          {missingVoiceNote && !sheetOpen && (
            <div
              role="status"
              className="rounded-2xl border-2 border-indigo/25 bg-white px-4 py-3 text-[18px] font-semibold text-indigo"
            >
              {missingVoiceNote}
            </div>
          )}
        </div>

        <div className="order-2 w-full lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1">
          <FeatureChips activeFeature={activeFeature} />
        </div>

        <div className="order-3 w-full space-y-4 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-2">
          {pilotSession && (
            <section
              aria-label="Pilot test session status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-teal bg-white px-5 py-4 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <ClipboardList
                  className="h-6 w-6 shrink-0 text-[#0A6E62]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-[18px] font-extrabold text-indigo">
                    Pilot session active: {pilotSession.participantCode}
                  </p>
                  <p className="text-[18px] text-[#334155]">
                    Only anonymous counts are stored — no audio or transcripts.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/pilot"
                  className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo/30 bg-cream px-4 py-2 text-[18px] font-bold text-indigo hover:border-indigo"
                >
                  <ClipboardList className="h-5 w-5" aria-hidden="true" />
                  <span>Pilot results</span>
                </Link>
                <button
                  type="button"
                  onClick={stopPilotSession}
                  className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-indigo px-4 py-2 text-[18px] font-bold text-white shadow"
                >
                  <Square className="h-5 w-5" aria-hidden="true" />
                  <span>Stop pilot</span>
                </button>
              </div>
            </section>
          )}

          <TranscriptPanel
            entries={entries}
            onExampleClick={(phrase) => void processUtterance(phrase, 1.0)}
          />
        </div>

        <div
          ref={demoSectionRef}
          className="order-4 w-full lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-3"
        >
          <DemoPanel
            activeScenarioId={activeDemoId}
            progressCurrent={demoProgress.current}
            progressTotal={demoProgress.total}
            onPlayScenario={(scenario) => void playDemoScenario(scenario)}
            onStopScenario={stopDemoPlayback}
          />
        </div>
      </main>

      <HowItWorksFooter />
      </div>
    </MotionConfig>
  );
}
