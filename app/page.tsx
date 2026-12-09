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
  Link2,
  MicOff,
  Play,
  Settings as SettingsIcon,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { AskBharatByteCard } from "@/components/AskBharatByteCard";
import { BharatByteMark } from "@/components/BharatByteMark";
import { BottomSheet } from "@/components/BottomSheet";
import { DemoPanel } from "@/components/DemoPanel";
import { ElderHome } from "@/components/ElderHome";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { FeatureChips, type ActiveFeatureId } from "@/components/FeatureChips";
import { HelperBubble } from "@/components/HelperBubble";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksFooter } from "@/components/HowItWorksFooter";
import { Onboarding } from "@/components/Onboarding";
import { PhoneFrame } from "@/components/PhoneFrame";
import { PilotConsent } from "@/components/PilotConsent";
import { ObserverNotesForm } from "@/components/ObserverNotesForm";
import { SafetyCard } from "@/components/SafetyCard";
import { ScreenHelp } from "@/components/ScreenHelp";
import { Settings } from "@/components/Settings";
import { SpeechDebugPanel } from "@/components/SpeechDebugPanel";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import {
  TranscriptPanel,
  type TranscriptEntry,
  type TurnTrace,
} from "@/components/TranscriptPanel";
import { detectCommand } from "@/lib/commands";
import { getElderGuides, getMe } from "@/lib/elderClient";
import {
  clearCachedFamilyGuides,
  loadCachedFamilyGuides,
  saveCachedFamilyGuides,
} from "@/lib/elderGuidesCache";
import {
  clearActiveGuide,
  loadActiveGuide,
  saveActiveGuide,
} from "@/lib/activeGuide";
import {
  DEMO_PAUSE_MS,
  DEMO_SCENARIOS,
  DEMO_TURN_AUDIO_CAP_MS,
  type DemoScenario,
} from "@/lib/demo";
import {
  createInitialState,
  handleUtterance,
  handleUtteranceWithAssist,
  type EngineResult,
  type EngineState,
  type ReplyKind,
} from "@/lib/engine";
import { requestLlmInterpretation } from "@/lib/interpretClient";
import type { InterpretRequestPayload } from "@/lib/interpretSchema";
import {
  getGuideById,
  setFamilyGuides,
} from "@/lib/guides";
import {
  APP_DISPLAY_NAMES,
  MESSAGES,
  SCREEN_NAMES,
  formatGenericCompletion,
  formatSafetyReply,
  formatScreenConfirmReply,
} from "@/lib/messages";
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
import { prepareTeachRequestText } from "@/lib/teachRequest";
import { wakeDatabase } from "@/lib/net";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import {
  isShowMyScreenUtterance,
  isUnknownTaskReply,
} from "@/lib/voiceIntents";
import {
  isRecognitionSupported,
  listenOnce,
  speak,
  stopAllSpeech,
  type SpeechDebugInfo,
} from "@/lib/speech";
import {
  cancelQueuedSpeech,
  registerDemoCancel,
  registerDemoTimer,
  registerStopHandler,
  stopAllAudio,
} from "@/lib/stopAll";
import type { Lang, LocalText, ScreenName } from "@/lib/types";

const IDLE_PROMPT: LocalText = {
  en: "Tap the mic and tell me what you need help with.",
  ta: "மைக்கைத் தட்டி, உங்களுக்கு என்ன உதவி வேண்டும் என்று சொல்லுங்கள்.",
  hi: "माइक दबाएँ और बताइए आपको किस काम में मदद चाहिए।",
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

const SILENCE_TIMEOUT_MS = 25_000;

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

const EXAMPLE_USER_SUBTITLES: Record<string, string> = {
  "Swiggy address maathanum": "I want to change my Swiggy address",
  "Amma-ku video call pannanum": "I want to make a video call to Amma",
  "मुझे ऑटो बुक करना है": "I want to book an auto",
};

export default function HomePage() {
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [sarvamConnected, setSarvamConnected] = useState(false);
  const [llmAvailable, setLlmAvailable] = useState(false);
  const [llmSucceeded, setLlmSucceeded] = useState(false);
  const [visionAvailable, setVisionAvailable] = useState(false);
  const [modeInfoOpen, setModeInfoOpen] = useState(false);
  const [paired, setPaired] = useState(false);
  const [connectedFamilyName, setConnectedFamilyName] = useState<string | null>(
    null
  );
  const [, setFamilyGuidesRev] = useState(0);
  const [isElderMode, setIsElderMode] = useState(false);
  const [idleChoicesVisible, setIdleChoicesVisible] = useState(false);
  // What the elder asked for when we did not know the task (redacted, max 80 chars).
  // Kept in memory only for the "Ask my family to teach me" preview; never logged.
  const [teachRequestText, setTeachRequestText] = useState<string | null>(null);
  const [screenHelpBlob, setScreenHelpBlob] = useState<Blob | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [pendingVoiceAfterOnboarding, setPendingVoiceAfterOnboarding] =
    useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pilotSession, setPilotSession] = useState<PilotSession | null>(null);
  const [pilotConsentOpen, setPilotConsentOpen] = useState(false);
  // The just-finished pilot session waiting for the observer's notes.
  const [observerSession, setObserverSession] = useState<PilotSession | null>(
    null
  );

  const [engineState, setEngineState] = useState<EngineState>(() =>
    createInitialState("en")
  );
  const [safetyReason, setSafetyReason] = useState<SafetyReason | null>(null);
  const [scamFlagged, setScamFlagged] = useState(false); // remembers a scam warning fired, so "help me" afterwards sends a scam message
  const [lastReplyKind, setLastReplyKind] = useState<ReplyKind | null>(null);
  const [uiScreen, setUiScreen] = useState<ScreenName>("phone_home");
  const [highlightTarget, setHighlightTarget] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hasOpenedBubble, setHasOpenedBubble] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [listeningMode, setListeningMode] = useState<"sarvam" | "browser">(
    "browser"
  );
  const [listenNotice, setListenNotice] = useState<string | null>(null);
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [debugInfo, setDebugInfo] = useState<SpeechDebugInfo>({
    speechMode: "browser",
    lastSttStatus: null,
    recordingDurationMs: null,
    speechDetected: null,
    noiseLevel: null,
    threshold: null,
    transcriptLength: 0,
    confidence: 0,
  });
  const [interimCaption, setInterimCaption] = useState("");
  const [lastHeardText, setLastHeardText] = useState<string | null>(null);
  const [heardLang, setHeardLang] = useState<Lang | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [pendingConfirm, setPendingConfirm] = useState<{
    text: string;
    confidence: number;
    detectedLang: Lang | null;
  } | null>(null);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [demoProgress, setDemoProgress] = useState({ current: 0, total: 0 });

  const [speechSupported, setSpeechSupported] = useState(true);
  const [micDenied, setMicDenied] = useState(false);
  const [usingBrowserVoice, setUsingBrowserVoice] = useState(false);
  const [missingVoiceLang, setMissingVoiceLang] = useState<Lang | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [displayText, setDisplayText] = useState<string>(IDLE_PROMPT.en);
  const [displayEnglishText, setDisplayEnglishText] = useState<string | null>(
    null
  );
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [activityTick, setActivityTick] = useState(0);

  const entryCounter = useRef(0);
  const demoRunIdRef = useRef(0);
  const lastNudgedStepRef = useRef<string | null>(null);
  const hadActiveGuideRef = useRef(false);
  const phoneSectionRef = useRef<HTMLDivElement | null>(null);
  const demoSectionRef = useRef<HTMLDivElement | null>(null);
  const screenPickerRef = useRef<HTMLInputElement | null>(null);

  // Start waking a sleeping family database in the background (result ignored).
  useEffect(() => {
    wakeDatabase();
  }, []);

  // Restore saved preferences, check recognition support, and inspect /api/status.
  useEffect(() => {
    const saved = loadPrefs();
    setPrefs(saved);
    setEngineState((prev) => ({ ...prev, lang: saved.lang }));
    setDisplayText(IDLE_PROMPT[saved.lang]);
    setDisplayEnglishText(saved.lang !== "en" ? IDLE_PROMPT.en : null);
    if (saved.pilotMode) {
      setPilotConsentOpen(true);
    }

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setDebugEnabled(params.get("debug") === "1");
      const standalone =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(display-mode: standalone)").matches;
      setIsElderMode(params.get("mode") === "elder" || standalone);

      const restored = loadActiveGuide();
      const restoredGuide = restored ? getGuideById(restored.guideId) : null;
      const isResumeLaunch = params.get("resume") === "1";
      const isStuckLaunch = params.get("stuck") === "1";
      if ((isResumeLaunch || isStuckLaunch) && restored && restoredGuide) {
        const safeIdx = Math.max(
          0,
          Math.min(restored.stepIndex, restoredGuide.steps.length - 1)
        );
        const restoredStep = restoredGuide.steps[safeIdx];

        hadActiveGuideRef.current = true;
        setEngineState({
          ...createInitialState(restored.lang),
          mode: isStuckLaunch ? "awaiting_screen" : "guiding",
          guideId: restoredGuide.guide_id,
          stepIndex: safeIdx,
        });
        setUiScreen(restoredStep.screen);
        setHighlightTarget(restoredStep.target);
        setDisplayText(
          isStuckLaunch
            ? MESSAGES.stuckPrompt[restored.lang]
            : restoredStep.instruction_text[restored.lang]
        );
        setDisplayEnglishText(
          restored.lang !== "en"
            ? isStuckLaunch
              ? MESSAGES.stuckPrompt.en
              : restoredStep.instruction_text.en
            : null
        );
        setSheetOpen(true);
        setHasOpenedBubble(true);
      }
    }

    const supported = isRecognitionSupported();
    setSpeechSupported(supported);
    if (!supported) {
      setShowTextFallback(true);
    }

    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sarvam?: boolean; llm?: boolean; vision?: boolean } | null) => {
        const sarvamOn = Boolean(data?.sarvam);
        setSarvamConnected(sarvamOn);
        setLlmAvailable(Boolean(data?.llm));
        setVisionAvailable(Boolean(data?.llm && data?.vision));
        setDebugInfo((prev) => ({
          ...prev,
          speechMode: sarvamOn ? "sarvam" : "browser",
        }));
      })
      .catch(() => {
        setSarvamConnected(false);
        setLlmAvailable(false);
        setVisionAvailable(false);
      });

    let elderCheckCancelled = false;
    void getMe().then((res) => {
      if (elderCheckCancelled) return;
      if (res.ok) {
        setPaired(true);
        setConnectedFamilyName(res.data.familyName);
        return;
      }

      if (
        res.status === 401 ||
        res.code === "unauthorized" ||
        res.code === "not_configured"
      ) {
        setPaired(false);
        setConnectedFamilyName(null);
        setFamilyGuides([]);
        clearCachedFamilyGuides();
        setFamilyGuidesRev((n) => n + 1);
        return;
      }

      // Offline fallback if /api/elder/me hits a network error.
      const cached = loadCachedFamilyGuides();
      if (cached.length > 0) {
        setFamilyGuides(cached);
        setFamilyGuidesRev((n) => n + 1);
      }
    });

    const unregisterStopSpeech = registerStopHandler(stopAllSpeech);
    const unregisterDemoCancel = registerDemoCancel(() => {
      demoRunIdRef.current += 1;
      setActiveDemoId(null);
      setDemoProgress({ current: 0, total: 0 });
    });

    const handlePageHide = () => {
      setIsListening(false);
      stopAllAudio();
    };
    const handleBeforeUnload = () => {
      setIsListening(false);
      stopAllAudio();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setIsListening(false);
        stopAllAudio();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("pagehide", handlePageHide);
      window.addEventListener("beforeunload", handleBeforeUnload);
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      elderCheckCancelled = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("pagehide", handlePageHide);
        window.removeEventListener("beforeunload", handleBeforeUnload);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      }
      stopAllAudio();
      unregisterDemoCancel();
      unregisterStopSpeech();
    };
  }, []);

  // When paired, sync published family guides on load, every 60s, and on visibilitychange.
  useEffect(() => {
    if (!paired) return;

    let cancelled = false;

    // Show the last cached family guides right away, so they work even while the
    // network is slow or offline (the sync below replaces them with fresh ones).
    const cachedAtStart = loadCachedFamilyGuides();
    if (cachedAtStart.length > 0) {
      setFamilyGuides(cachedAtStart);
      setFamilyGuidesRev((n) => n + 1);
    }

    const syncGuides = async () => {
      const res = await getElderGuides();
      if (cancelled) return;

      if (res.ok) {
        setFamilyGuides(res.data);
        saveCachedFamilyGuides(res.data);
        setFamilyGuidesRev((n) => n + 1);
        return;
      }

      if (res.status === 401 || res.code === "unauthorized") {
        setPaired(false);
        setConnectedFamilyName(null);
        setFamilyGuides([]);
        clearCachedFamilyGuides();
        setFamilyGuidesRev((n) => n + 1);
        return;
      }

      // Offline or transient error: fall back to last cached family guides.
      const cached = loadCachedFamilyGuides();
      setFamilyGuides(cached);
      setFamilyGuidesRev((n) => n + 1);
    };

    void syncGuides();

    const intervalId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void syncGuides();
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState !== "hidden") {
        void syncGuides();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [paired]);

  // Persist the active guide and step for 30 minutes across Android Share Target hops.
  useEffect(() => {
    if (activeDemoId) return;

    if (
      (engineState.mode === "guiding" ||
        engineState.mode === "awaiting_screen" ||
        engineState.mode === "safety" ||
        engineState.mode === "handoff") &&
      engineState.guideId
    ) {
      hadActiveGuideRef.current = true;
      saveActiveGuide({
        guideId: engineState.guideId,
        stepIndex: engineState.stepIndex,
        lang: engineState.lang,
      });
    } else if (
      hadActiveGuideRef.current &&
      (engineState.mode === "done" || engineState.mode === "idle")
    ) {
      hadActiveGuideRef.current = false;
      clearActiveGuide();
    }
  }, [
    activeDemoId,
    engineState.guideId,
    engineState.lang,
    engineState.mode,
    engineState.stepIndex,
  ]);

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

  // Gently encourage the user if silent for 25 seconds while guiding (once per step, never overwrites step text).
  useEffect(() => {
    if (
      engineState.mode !== "guiding" ||
      isListening ||
      activeDemoId !== null
    ) {
      return;
    }

    const active = engineState.guideId ? getGuideById(engineState.guideId) : null;
    const step = active ? active.steps[engineState.stepIndex] : null;
    if (step?.screen === "wa_calling") {
      return;
    }

    const stepKey = `${engineState.guideId ?? "none"}:${engineState.stepIndex}`;
    if (lastNudgedStepRef.current === stepKey) {
      return;
    }

    const timer = setTimeout(() => {
      lastNudgedStepRef.current = stepKey;
      const nudgeText = SILENCE_NUDGE[engineState.lang];
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: nudgeText,
          englishSubtitle:
            engineState.lang !== "en" ? SILENCE_NUDGE.en : null,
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
    engineState.guideId,
    engineState.stepIndex,
    engineState.lang,
    isListening,
    activeDemoId,
    activityTick,
    nextEntryId,
    speakWithVoiceCheck,
  ]);

  function stopDemoPlayback() {
    stopAllAudio();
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
      if (idleChoicesVisible) {
        setDisplayText(MESSAGES.availableTasks[lang]);
        setDisplayEnglishText(lang !== "en" ? MESSAGES.availableTasks.en : null);
      } else {
        setDisplayText(IDLE_PROMPT[lang]);
        setDisplayEnglishText(lang !== "en" ? IDLE_PROMPT.en : null);
      }
    } else if (
      engineState.mode === "guiding" ||
      engineState.mode === "awaiting_screen"
    ) {
      const active = engineState.guideId
        ? getGuideById(engineState.guideId)
        : null;
      const step = active?.steps[engineState.stepIndex];
      if (step) {
        setDisplayText(step.instruction_text[lang]);
        setDisplayEnglishText(lang !== "en" ? step.instruction_text.en : null);
      }
    }
  }

  function buildTurnTrace(
    prevState: EngineState,
    result: EngineResult,
    safeUserText: string
  ): TurnTrace {
    const isUnknown = result.reply.text === MESSAGES.unknownTask[result.reply.lang];
    const heardRedacted = isUnknown
      ? "(not stored)"
      : safeUserText || "(silence / low confidence)";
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

  function resolveEnglishReplySubtitle(
    result: EngineResult,
    safeUserText: string
  ): string | null {
    if (result.reply.lang === "en") return null;

    if (result.reply.kind === "safety") {
      return formatSafetyReply("en", result.safetyReason ?? null);
    }
    if (result.reply.kind === "handoff") {
      return MESSAGES.handoffMessage.en;
    }

    const active = result.state.guideId
      ? getGuideById(result.state.guideId)
      : null;

    if (result.reply.kind === "success") {
      if (active?.source === "family") {
        const appLabel = active.app_name ?? active.app_id;
        return formatGenericCompletion(
          "en",
          active.title[result.reply.lang],
          appLabel
        );
      }
      return MESSAGES.successDone.en;
    }

    if (active?.source === "family") {
      return null;
    }

    const step = active
      ? (active.steps[result.state.stepIndex] ?? active.steps[0])
      : null;

    if (result.reply.kind === "instruction" && step) {
      const cmd = detectCommand(safeUserText);
      return cmd === "simplify" ? step.simple_text.en : step.instruction_text.en;
    }
    if (result.reply.kind === "confirm" && step) {
      return formatScreenConfirmReply("en", step.screen, step.instruction_text.en);
    }

    const lang = result.reply.lang;
    if (result.reply.text === MESSAGES.unknownTask[lang]) {
      return MESSAGES.unknownTask.en;
    }
    if (result.reply.text === MESSAGES.availableTasks[lang]) {
      return MESSAGES.availableTasks.en;
    }
    if (result.reply.text === MESSAGES.exitTask[lang]) return MESSAGES.exitTask.en;
    if (result.reply.text === MESSAGES.idleClarifyAll[lang]) {
      return MESSAGES.idleClarifyAll.en;
    }
    if (result.reply.text === MESSAGES.stuckPrompt[lang]) {
      return MESSAGES.stuckPrompt.en;
    }
    if (result.reply.text === MESSAGES.screenMismatchClarify[lang]) {
      return MESSAGES.screenMismatchClarify.en;
    }
    if (result.reply.text === MESSAGES.retryLowConfidence[lang]) {
      return MESSAGES.retryLowConfidence.en;
    }

    return step ? step.instruction_text.en : MESSAGES.idleClarifyAll.en;
  }

  function applyEngineResult(
    prevState: EngineState,
    result: EngineResult,
    rawText: string,
    isDemo: boolean,
    speakerLabel?: string,
    userEnglishSubtitle?: string | null
  ) {
    const safeUserText = redact(rawText).trim();
    const trace = buildTurnTrace(prevState, result, safeUserText);
    const replyEnglish = resolveEnglishReplySubtitle(
      result,
      safeUserText
    );
    const computedUserSub =
      userEnglishSubtitle ??
      EXAMPLE_USER_SUBTITLES[safeUserText] ??
      null;

    setEngineState(result.state);
    setSafetyReason(result.safetyReason ?? null);
    if (result.safetyReason) setScamFlagged(true);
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
    setDisplayEnglishText(replyEnglish);
    if (result.reply.text !== MESSAGES.unknownTask[result.reply.lang]) {
      setIdleChoicesVisible(false);
    }

    setEntries((prev) => {
      const next = [...prev];
      if (safeUserText) {
        next.push({
          id: nextEntryId(),
          speaker: "user",
          speakerLabel: speakerLabel ?? "You said",
          isDemo,
          text: safeUserText,
          englishSubtitle: computedUserSub,
          lang: result.state.lang,
        });
      }
      next.push({
        id: nextEntryId(),
        speaker: "assistant",
        text: result.reply.text,
        englishSubtitle: replyEnglish,
        lang: result.reply.lang,
        replyKind: result.reply.kind,
        usedAiAssist: result.usedAiAssist,
        trace,
      });
      return next;
    });
  }

  const interpretWithBadge = useCallback(
    async (payload: InterpretRequestPayload) => {
      const output = await requestLlmInterpretation(payload);
      if (output !== null) {
        setLlmSucceeded(true);
      }
      return output;
    },
    []
  );

  async function processUtterance(
    rawText: string,
    confidence: number,
    detectedLang: Lang | null = null,
    usedTextFallback = false
  ) {
    stopAllAudio();
    setListenNotice(null);
    setActivityTick((n) => n + 1);

    const safeInput = redact(rawText).trim();
    const safetyPreview = safeInput ? checkSafety(safeInput) : { risky: false };
    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      isShowMyScreenUtterance(safeInput)
    ) {
      setLastHeardText(null);
      screenPickerRef.current?.click();
      return;
    }

    const prevState = engineState;
    const prevMode = engineState.mode;
    const rawResult = await handleUtteranceWithAssist(
      engineState,
      rawText,
      confidence,
      detectedLang,
      interpretWithBadge
    );
    const isUnknownTask = isUnknownTaskReply(
      rawResult.reply.text,
      rawResult.reply.lang
    );
    const result: EngineResult = isUnknownTask
      ? {
        ...rawResult,
        reply: {
          ...rawResult.reply,
          text: MESSAGES.unknownTask[rawResult.reply.lang],
        },
      }
      : rawResult;

    if (result.state.lang !== prefs.lang) {
      setPrefs((prev) => {
        const nextPrefs = { ...prev, lang: result.state.lang };
        savePrefs(nextPrefs);
        return nextPrefs;
      });
    }

    if (isUnknownTask) {
      // Never store what the elder said when the request does not match any guide.
      // Only a paired phone may offer "Ask my family to teach me" (scam-like text is refused).
      setTeachRequestText(
        paired && !prefs.demoMode ? prepareTeachRequestText(rawText) : null
      );
      setLastHeardText(null);
      setIdleChoicesVisible(true);
      applyEngineResult(prevState, result, "", false, "You said");
    } else {
      setTeachRequestText(null);
      applyEngineResult(prevState, result, rawText, false, "You said");
    }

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

    if (!result.showTextFallback) {
      await speakWithVoiceCheck(result.reply.text, result.reply.lang);
    }
  }

  async function playDemoScenario(scenario: DemoScenario) {
    stopAllAudio();
    setEntries([]);
    setListenNotice(null);
    setScamFlagged(false);
    lastNudgedStepRef.current = null;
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
    setDisplayEnglishText(scenario.lang !== "en" ? IDLE_PROMPT.en : null);

    for (let i = 0; i < scenario.utterances.length; i += 1) {
      if (demoRunIdRef.current !== runId) return;

      const prevState = currentState;
      const utterance = scenario.utterances[i];
      const result = handleUtterance(currentState, utterance.text, 1.0);
      currentState = result.state;
      setDemoProgress({ current: i + 1, total: scenario.utterances.length });
      applyEngineResult(
        prevState,
        result,
        utterance.text,
        true,
        STORY_SPEAKER_LABEL[scenario.id],
        utterance.en
      );

      await new Promise<void>((resolve) => {
        let settled = false;
        let unregisterCap: (() => void) | null = null;
        const finish = () => {
          if (settled) return;
          settled = true;
          unregisterCap?.();
          clearTimeout(capTimer);
          resolve();
        };
        const capTimer = setTimeout(() => {
          cancelQueuedSpeech();
          finish();
        }, DEMO_TURN_AUDIO_CAP_MS);
        unregisterCap = registerDemoTimer(capTimer, finish);
        void speakWithVoiceCheck(result.reply.text, result.reply.lang, true).then(
          finish
        );
      });

      if (demoRunIdRef.current !== runId) return;

      if (i < scenario.utterances.length - 1) {
        await new Promise<void>((resolve) => {
          let unregisterTimer: (() => void) | null = null;
          const timer = setTimeout(() => {
            unregisterTimer?.();
            resolve();
          }, DEMO_PAUSE_MS);
          unregisterTimer = registerDemoTimer(timer, () => resolve());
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

  function openVoiceHelperOrOnboarding() {
    setHasOpenedBubble(true);
    if (!prefs.onboarded) {
      setPendingVoiceAfterOnboarding(true);
      setOnboardingOpen(true);
      return;
    }
    setSheetOpen(true);
  }

  function handleTryVoice() {
    stopDemoPlayback();
    phoneSectionRef.current?.scrollIntoView?.({
      behavior: "smooth",
      block: "start",
    });
    openVoiceHelperOrOnboarding();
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
      setObserverSession(ended); // ask the observer for notes
    }
    setPilotSession(null);
    const nextPrefs = { ...prefs, pilotMode: false };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
  }

  async function handleMicTap() {
    setActivityTick((n) => n + 1);
    if (isListening) {
      stopAllAudio();
      setIsListening(false);
      return;
    }

    if (!speechSupported && !sarvamConnected) {
      setShowTextFallback(true);
      return;
    }

    stopAllAudio();
    setMicDenied(false);
    setPendingConfirm(null);
    setListenNotice(null);
    setInterimCaption("");
    setAudioLevel(0);
    setListeningMode(sarvamConnected && !usingBrowserVoice ? "sarvam" : "browser");
    setIsListening(true);

    let denied = false;
    const { text, confidence, detectedLang, reason } = await listenOnce(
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
        onInterim: (safeInterim) => {
          setInterimCaption(redact(safeInterim));
        },
        onAudioLevel: (level) => {
          setAudioLevel(level);
        },
        onListeningModeChange: (mode) => {
          setListeningMode(mode);
        },
        onStatusMessage: (message) => {
          setListenNotice(message);
        },
        onDebug: (partial) => {
          setDebugInfo((prev) => ({ ...prev, ...partial }));
        },
      }
    );
    setIsListening(false);
    setInterimCaption("");
    setAudioLevel(0);

    if (denied) {
      return;
    }

    if (reason === "no_speech") {
      setListenNotice(
        (prev) =>
          prev ||
          "I didn't hear anything. Tap the mic and speak when you see 'Listening'."
      );
      return;
    }

    const safeFinal = redact(text).trim();
    if (safeFinal) {
      setListenNotice(null);
      setLastHeardText(safeFinal);
      setHeardLang(detectedLang ?? engineState.lang);
    }

    if (safeFinal && confidence >= 0.5 && confidence <= 0.75) {
      setPendingConfirm({
        text: safeFinal,
        confidence,
        detectedLang: detectedLang ?? null,
      });
      return;
    }

    await processUtterance(safeFinal, confidence, detectedLang ?? null);
  }

  async function handleConfirmPending() {
    if (!pendingConfirm) return;
    const confirmed = pendingConfirm;
    setPendingConfirm(null);
    await processUtterance(confirmed.text, 1.0, confirmed.detectedLang);
  }

  function handleRetryListen() {
    setPendingConfirm(null);
    setInterimCaption("");
    void handleMicTap();
  }

  async function handleEditHeardSubmit(editedText: string) {
    const safeEdited = redact(editedText).trim();
    if (!safeEdited) return;
    setPendingConfirm(null);
    setLastHeardText(safeEdited);
    await processUtterance(safeEdited, 1.0, heardLang ?? null, true);
  }

  function handlePause() {
    stopAllAudio();
    setIsListening(false);
    setActivityTick((n) => n + 1);
  }

  function handleShareScreenshot(file: File) {
    // Process screenshots locally via tesseract.js OCR — never call /api/vision.
    stopAllAudio();
    setScreenshotError(null);
    setScreenHelpBlob(file);
  }

  function returnToCurrentGuideStep() {
    const active = engineState.guideId ? getGuideById(engineState.guideId) : null;
    if (!active) {
      setEngineState((prev) => ({
        ...prev,
        mode: "idle",
        mismatchCount: 0,
      }));
      setSafetyReason(null);
      setLastReplyKind(null);
      setUiScreen("phone_home");
      setHighlightTarget(null);
      setDisplayText(IDLE_PROMPT[engineState.lang]);
      setDisplayEnglishText(
        engineState.lang !== "en" ? IDLE_PROMPT.en : null
      );
      setActivityTick((n) => n + 1);
      return;
    }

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
    setDisplayEnglishText(
      engineState.lang !== "en" ? step.instruction_text.en : null
    );
    setActivityTick((n) => n + 1);
  }

  function handleSelectGuideChip(guideId: string) {
    stopAllAudio();
    const selected = getGuideById(guideId);
    if (!selected) return;

    const guideLang =
      selected.source === "family" && selected.languages?.[0]
        ? selected.languages[0]
        : engineState.lang;
    const firstStep = selected.steps[0];
    setIdleChoicesVisible(false);
    setSafetyReason(null);
    setScamFlagged(false);
    setLastReplyKind("instruction");
    setEngineState((prev) => ({
      ...prev,
      lang: guideLang,
      mode: "guiding",
      guideId: selected.guide_id,
      stepIndex: 0,
      failCount: 0,
      mismatchCount: 0,
    }));
    setUiScreen(firstStep.screen);
    setHighlightTarget(firstStep.target);
    setDisplayText(firstStep.instruction_text[guideLang]);
    setDisplayEnglishText(
      guideLang !== "en" ? firstStep.instruction_text.en : null
    );
    setSheetOpen(true);
    setActivityTick((n) => n + 1);
    void speakWithVoiceCheck(firstStep.instruction_text[guideLang], guideLang);
  }

  function handleWhatCanYouHelpWith() {
    stopAllAudio();
    setTeachRequestText(null);
    const lang = engineState.lang;
    setEngineState((prev) => ({
      ...prev,
      mode: "idle",
      guideId: null,
      stepIndex: 0,
      mismatchCount: 0,
    }));
    setSafetyReason(null);
    setUiScreen("phone_home");
    setHighlightTarget(null);
    setIdleChoicesVisible(true);
    setDisplayText(MESSAGES.availableTasks[lang]);
    setDisplayEnglishText(lang !== "en" ? MESSAGES.availableTasks.en : null);
    setActivityTick((n) => n + 1);
    void speakWithVoiceCheck(MESSAGES.availableTasks[lang], lang);
  }

  function handleRestart() {
    stopDemoPlayback();
    clearActiveGuide();
    hadActiveGuideRef.current = false;
    lastNudgedStepRef.current = null;
    setIdleChoicesVisible(false);
    setTeachRequestText(null);
    setEngineState(createInitialState(prefs.lang));
    setSafetyReason(null);
    setScamFlagged(false);
    setLastReplyKind(null);
    setPendingConfirm(null);
    setListenNotice(null);
    setInterimCaption("");
    setLastHeardText(null);
    setHeardLang(null);
    setAudioLevel(0);
    setUiScreen("phone_home");
    setHighlightTarget(null);
    setDisplayText(IDLE_PROMPT[prefs.lang]);
    setDisplayEnglishText(prefs.lang !== "en" ? IDLE_PROMPT.en : null);
    setActivityTick((n) => n + 1);
  }

  const activeGuide = engineState.guideId
    ? getGuideById(engineState.guideId)
    : null;
  const currentStep = activeGuide
    ? (activeGuide.steps[engineState.stepIndex] ?? activeGuide.steps[0])
    : null;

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

  const isFamilyGuide = activeGuide?.source === "family";
  const activeAppName = activeGuide
    ? (activeGuide.app_name ?? APP_DISPLAY_NAMES[activeGuide.app_id] ?? activeGuide.app_id)
    : "Phone";
  const activeHandoffStepName =
    isFamilyGuide && activeGuide
      ? activeGuide.title[engineState.lang]
      : currentStep
        ? SCREEN_NAMES[currentStep.screen][engineState.lang]
        : SCREEN_NAMES[uiScreen][engineState.lang];
  const familyCompletionMessage =
    isFamilyGuide && activeGuide
      ? formatGenericCompletion(
        engineState.lang,
        activeGuide.title[engineState.lang],
        activeAppName
      )
      : undefined;
  const familyCompletionActionLabel = isFamilyGuide
    ? "Back to home"
    : undefined;
  const shortTask = activeGuide
    ? (SHORT_GUIDE_TITLE[activeGuide.guide_id] ??
      activeGuide.title[engineState.lang] ??
      "Guide")
    : "Helper";
  const phoneContextLabel =
    engineState.mode === "idle" || !activeGuide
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

  // Ensure a running guide always shows its current step instruction rather than the idle prompt.
  const isGuideActive =
    Boolean(activeGuide) &&
    (engineState.mode === "guiding" || engineState.mode === "awaiting_screen");
  const sheetInstructionText =
    isGuideActive &&
      currentStep &&
      (!displayText || displayText === IDLE_PROMPT[engineState.lang])
      ? currentStep.instruction_text[engineState.lang]
      : displayText;
  const sheetEnglishText =
    isGuideActive &&
      currentStep &&
      engineState.lang !== "en" &&
      (!displayEnglishText || displayEnglishText === IDLE_PROMPT.en)
      ? currentStep.instruction_text.en
      : displayEnglishText;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-cream text-[#1A1F36]">
        {onboardingOpen && (
          <Onboarding
            initialPrefs={prefs}
            onComplete={(updated) => {
              setPrefs(updated);
              setEngineState((prev) => ({ ...prev, lang: updated.lang }));
              if (engineState.mode === "idle") {
                setDisplayText(IDLE_PROMPT[updated.lang]);
                setDisplayEnglishText(
                  updated.lang !== "en" ? IDLE_PROMPT.en : null
                );
              } else if (currentStep) {
                setDisplayText(currentStep.instruction_text[updated.lang]);
                setDisplayEnglishText(
                  updated.lang !== "en" ? currentStep.instruction_text.en : null
                );
              }
              setOnboardingOpen(false);
              if (pendingVoiceAfterOnboarding) {
                setPendingVoiceAfterOnboarding(false);
                setSheetOpen(true);
              }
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
              if (updated.pilotMode && !pilotSession && !pilotConsentOpen) {
                setPilotConsentOpen(true);
              } else if (!updated.pilotMode && pilotSession) {
                const ended: PilotSession = {
                  ...pilotSession,
                  endTime: new Date().toISOString(),
                };
                savePilotSession(ended);
                setPilotSession(null);
                setObserverSession(ended); // ask the observer for notes
              }
              if (updated.lang !== prefs.lang) {
                applyLanguage(updated.lang);
              }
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

        {/* After each pilot session: observer notes, saved in localStorage only */}
        {observerSession && (
          <ObserverNotesForm
            participantCode={observerSession.participantCode}
            onSave={(notes) => {
              savePilotSession({ ...observerSession, observer: notes });
              setObserverSession(null);
            }}
            onSkip={() => setObserverSession(null)}
          />
        )}

        <header className="bg-white/95 shadow-sm">
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-3">
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <BharatByteMark className="h-7 w-7 shrink-0 sm:h-8 sm:w-8" />
                <h1 className="type-body text-[calc(20px*var(--text-scale))] font-extrabold tracking-tight text-indigo sm:text-[calc(22px*var(--text-scale))]">
                  BharatByte
                </h1>
                <button
                  type="button"
                  onClick={() => setModeInfoOpen((prev) => !prev)}
                  aria-expanded={modeInfoOpen}
                  aria-label="Voice and AI mode status"
                  className="type-meta inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-teal/50 bg-teal/10 px-2.5 py-1 text-[13px] font-extrabold text-[#062B27] transition hover:border-teal sm:gap-2 sm:px-3 sm:text-[14px]"
                >
                  <span>
                    {sarvamConnected
                      ? "Sarvam voice connected"
                      : "Free browser voice"}
                  </span>
                  {llmAvailable && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-indigo px-2 py-0.5 text-[12px] font-bold text-white">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>{llmSucceeded ? "AI assist on" : "AI key set"}</span>
                    </span>
                  )}
                </button>
                {connectedFamilyName && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-teal/50 bg-teal/15 px-3 py-1 text-[13px] font-extrabold text-[#065E53]">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Connected to {connectedFamilyName}</span>
                  </span>
                )}
              </div>
              <p className="type-meta hidden font-semibold text-[#0A6E62] md:block">
                Fewer &apos;How do I do this?&apos; calls. More &apos;How are
                you?&apos; calls.
              </p>
            </div>

            <div
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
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
                    className={`type-chip inline-flex min-h-[56px] items-center gap-1 rounded-2xl border px-2.5 py-1.5 font-bold transition sm:gap-1.5 sm:px-3 sm:py-2 ${active
                      ? "border-indigo bg-indigo text-white shadow-sm"
                      : "border-[#E5DAC5] bg-cream text-[#1A1F36] hover:border-indigo"
                      }`}
                  >
                    <Globe className="h-4 w-4" aria-hidden="true" />
                    <span>{opt.label}</span>
                    {active && <Check className="h-4 w-4" aria-hidden="true" />}
                  </button>
                );
              })}

              {!prefs.demoMode && (
                <button
                  type="button"
                  onClick={handleTryDemoClick}
                  className="type-chip inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl bg-saffron px-3 py-1.5 font-extrabold text-[#1A1F36] shadow-sm sm:px-3.5 sm:py-2"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Try demo</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings"
                className="type-chip inline-flex min-h-[56px] items-center gap-1.5 rounded-2xl border border-[#E5DAC5] bg-white px-3 py-1.5 font-bold text-indigo hover:border-indigo sm:px-3.5 sm:py-2"
              >
                <SettingsIcon className="h-4 w-4" aria-hidden="true" />
                <span>Settings</span>
              </button>
            </div>
          </div>

          <div className="px-4 sm:px-6">
            {modeInfoOpen && (
              <div
                role="status"
                className="type-chip mx-auto mb-3 max-w-[1200px] space-y-2 rounded-[16px] border border-[#E5DAC5] bg-cream px-4 py-3 font-semibold text-[#1A1F36]"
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
                {!sarvamConnected && !bannerDismissed && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal/40 bg-white px-3 py-2 text-[#062B27]">
                    <span className="type-meta font-bold">
                      Running in free browser-voice mode. Demo mode available.
                    </span>
                    <button
                      type="button"
                      onClick={() => setBannerDismissed(true)}
                      aria-label="Dismiss mode notice"
                      className="type-meta inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E5DAC5] bg-cream px-3 py-1 font-bold text-[#1A1F36]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      <span>Dismiss</span>
                    </button>
                  </div>
                )}
              </div>
            )}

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
            className="h-[3px] w-full bg-gradient-to-r from-saffron via-[#F28C28] to-teal"
          />
        </header>

        {isElderMode ? (
          <main className="w-full">
            <ElderHome
              lang={engineState.lang}
              connectedFamilyName={connectedFamilyName}
              mode={engineState.mode}
              stepIndex={engineState.stepIndex}
              totalSteps={activeGuide ? activeGuide.steps.length : 0}
              instructionText={sheetInstructionText}
              englishSubtitle={sheetEnglishText}
              isListening={isListening}
              listeningMode={listeningMode}
              listenNotice={listenNotice}
              interimCaption={interimCaption}
              lastHeardText={lastHeardText}
              audioLevel={audioLevel}
              pendingConfirm={pendingConfirm}
              showTextFallback={showTextFallback}
              missingVoiceNote={missingVoiceNote}
              speechSupported={speechSupported}
              micDenied={micDenied}
              showGuideChips={idleChoicesVisible && engineState.mode === "idle"}
              teachRequestText={teachRequestText}
              safetyReason={safetyReason}
              scamFlagged={scamFlagged}
              demoMode={prefs.demoMode}
              paired={paired && !prefs.demoMode}
              activeAppName={activeAppName}
              stepName={activeHandoffStepName}
              completionMessage={familyCompletionMessage}
              completionActionLabel={familyCompletionActionLabel}
              guideId={engineState.guideId}
              stepId={currentStep?.step_id ?? null}
              contactName={prefs.contactName}
              contactPhone={prefs.contactPhone}
              contactConsent={prefs.contactConsent}
              onMicTap={() => void handleMicTap()}
              onDone={() => void processUtterance("done", 1.0)}
              onRepeat={() => void processUtterance("repeat", 1.0)}
              onHelp={() => void processUtterance("help me", 1.0)}
              onSubmitText={(text) =>
                void processUtterance(text, 1.0, null, true)
              }
              onConfirmPending={() => void handleConfirmPending()}
              onRetryListen={handleRetryListen}
              onEditSubmit={(edited) => void handleEditHeardSubmit(edited)}
              onSelectGuide={handleSelectGuideChip}
              onTellFamily={() => void processUtterance("help me", 1.0)}
              onShowMyScreen={() => screenPickerRef.current?.click()}
              onWhatCanYouHelpWith={handleWhatCanYouHelpWith}
              onContinueFromCard={returnToCurrentGuideStep}
              onFallbackToHandoff={() => {
                setScamFlagged(true);
                setEngineState((prev) => ({
                  ...prev,
                  mode: "handoff",
                  mismatchCount: 0,
                }));
              }}
              onOpenSettings={() => setSettingsOpen(true)}
              onRestart={handleRestart}
            />
          </main>
        ) : (
          <>
            <HeroSection
              onWatchKamala={handleWatchKamala}
              onTryVoice={handleTryVoice}
            />

            <AskBharatByteCard
              lang={engineState.lang}
              promptText={IDLE_PROMPT[engineState.lang]}
              englishSubtitle={
                engineState.lang !== "en" ? IDLE_PROMPT.en : null
              }
              onOpenVoice={handleTryVoice}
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
                  subtitleLabel={
                    isFamilyGuide
                      ? `${activeAppName} · on your phone`
                      : "Simulated app for demonstration"
                  }
                  appName={activeAppName}
                  hasBottomOverlay={
                    sheetOpen ||
                    engineState.mode === "safety" ||
                    engineState.mode === "handoff" ||
                    engineState.mode === "done"
                  }
                  onScreenChange={(nextScreen) => {
                    // Tapping inside the simulated app updates only the visual screen;
                    // the guided spoken step advances when the user says "done".
                    setUiScreen(nextScreen);
                  }}
                  overlay={(containerRef) => (
                    <>
                      {!sheetOpen && engineState.mode !== "done" && (
                        <HelperBubble
                          constraintsRef={containerRef}
                          showTooltip={!hasOpenedBubble}
                          onOpen={openVoiceHelperOrOnboarding}
                        />
                      )}

                      <AnimatePresence>
                        <BottomSheet
                          key="bottom-sheet"
                          isOpen={sheetOpen && engineState.mode !== "done"}
                          mode={engineState.mode}
                          lang={engineState.lang}
                          stepIndex={engineState.stepIndex}
                          totalSteps={activeGuide ? activeGuide.steps.length : 0}
                          instructionText={sheetInstructionText}
                          englishSubtitle={sheetEnglishText}
                          isListening={isListening}
                          listeningMode={listeningMode}
                          listenNotice={listenNotice}
                          interimCaption={interimCaption}
                          lastHeardText={lastHeardText}
                          heardLang={heardLang}
                          audioLevel={audioLevel}
                          pendingConfirm={pendingConfirm}
                          showTextFallback={showTextFallback}
                          missingVoiceNote={missingVoiceNote}
                          showGuideChips={
                            idleChoicesVisible && engineState.mode === "idle"
                          }
                          teachRequestText={teachRequestText}
                          visionAvailable={visionAvailable}
                          isReadingScreenshot={false}
                          screenshotError={screenshotError}
                          onShareScreenshot={(file) =>
                            handleShareScreenshot(file)
                          }
                          onCollapse={() => setSheetOpen(false)}
                          onMicTap={() => void handleMicTap()}
                          onDone={() => void processUtterance("done", 1.0)}
                          onRepeat={() => void processUtterance("repeat", 1.0)}
                          onPause={handlePause}
                          onHelp={() => void processUtterance("help me", 1.0)}
                          onResetTask={handleRestart}
                          onSelectGuide={handleSelectGuideChip}
                          onTellFamily={() =>
                            void processUtterance("help me", 1.0)
                          }
                          onSubmitText={(text) =>
                            void processUtterance(text, 1.0, null, true)
                          }
                          onConfirmPending={() => void handleConfirmPending()}
                          onRetryListen={handleRetryListen}
                          onEditSubmit={(edited) =>
                            void handleEditHeardSubmit(edited)
                          }
                        />

                        {engineState.mode === "safety" && (
                          <SafetyCard
                            key="safety-card"
                            lang={engineState.lang}
                            reason={safetyReason}
                            paired={paired && !prefs.demoMode}
                            guideId={engineState.guideId}
                            stepId={currentStep?.step_id ?? null}
                            onContinue={returnToCurrentGuideStep}
                            onFallbackToHandoff={() => {
                              setScamFlagged(true);
                              setEngineState((prev) => ({
                                ...prev,
                                mode: "handoff",
                                mismatchCount: 0,
                              }));
                            }}
                          />
                        )}

                        {engineState.mode === "handoff" && (
                          <FamilyHandoff
                            key="family-handoff"
                            lang={engineState.lang}
                            appName={activeAppName}
                            stepName={activeHandoffStepName}
                            situation={scamFlagged ? "scam" : "stuck"}
                            demoMode={prefs.demoMode}
                            paired={paired && !prefs.demoMode}
                            guideId={engineState.guideId}
                            stepId={currentStep?.step_id ?? null}
                            contactName={prefs.contactName}
                            contactPhone={prefs.contactPhone}
                            contactConsent={prefs.contactConsent}
                            onCancel={returnToCurrentGuideStep}
                            onOpenSettings={() => setSettingsOpen(true)}
                          />
                        )}

                        {engineState.mode === "done" && (
                          <SuccessCard
                            key="success-card"
                            message={familyCompletionMessage}
                            actionLabel={familyCompletionActionLabel}
                            onRestart={handleRestart}
                          />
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

              <div className="order-4 w-full lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-1">
                <FeatureChips activeFeature={activeFeature} />
              </div>

              <div className="order-2 w-full space-y-4 lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-2">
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

                {debugEnabled && <SpeechDebugPanel info={debugInfo} />}
              </div>

              <div
                ref={demoSectionRef}
                className="order-3 w-full lg:order-none lg:col-span-7 lg:col-start-6 lg:row-start-3"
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
          </>
        )}

        <input
          ref={screenPickerRef}
          type="file"
          accept="image/*"
          aria-label="Choose screen image"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              handleShareScreenshot(file);
            }
          }}
          className="sr-only"
        />

        {screenHelpBlob && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="On-device screen help dialog"
            className="fixed inset-0 z-50 overflow-y-auto bg-[#FFF8EE]/95 px-4 py-6"
          >
            <ScreenHelp
              imageBlob={screenHelpBlob}
              activeGuide={activeGuide ?? null}
              stepIndex={engineState.stepIndex}
              lang={engineState.lang}
              showDebugWords={debugEnabled}
              onSelectGuide={(guideId) => {
                const selected = getGuideById(guideId);
                if (!selected) return;
                const guideLang =
                  selected.source === "family" && selected.languages?.[0]
                    ? selected.languages[0]
                    : engineState.lang;
                const firstStep = selected.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  lang: guideLang,
                  mode: "guiding",
                  guideId: selected.guide_id,
                  stepIndex: 0,
                  failCount: 0,
                  mismatchCount: 0,
                }));
                setUiScreen(firstStep.screen);
                setHighlightTarget(firstStep.target);
                setDisplayText(firstStep.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en"
                    ? firstStep.instruction_text.en
                    : null
                );
                setSheetOpen(true);
              }}
              onStepSynced={(newIndex) => {
                if (!activeGuide) return;
                const guideLang =
                  activeGuide.source === "family" && activeGuide.languages?.[0]
                    ? activeGuide.languages[0]
                    : engineState.lang;
                const step =
                  activeGuide.steps[newIndex] ?? activeGuide.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  mode: "guiding",
                  stepIndex: newIndex,
                  mismatchCount: 0,
                }));
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" ? step.instruction_text.en : null
                );
              }}
              onNotSure={(syncedIdx) => {
                setEngineState((prev) => ({
                  ...prev,
                  mode: "awaiting_screen",
                  stepIndex: syncedIdx,
                }));
                setDisplayText(MESSAGES.screenDifferent[engineState.lang]);
                setDisplayEnglishText(
                  engineState.lang !== "en"
                    ? MESSAGES.screenDifferent.en
                    : null
                );
              }}
              onGoBackStep={(prevIdx) => {
                setScreenHelpBlob(null);
                if (!activeGuide) return;
                const guideLang =
                  activeGuide.source === "family" && activeGuide.languages?.[0]
                    ? activeGuide.languages[0]
                    : engineState.lang;
                const step = activeGuide.steps[prevIdx] ?? activeGuide.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  mode: "guiding",
                  stepIndex: prevIdx,
                  mismatchCount: 0,
                }));
                setSafetyReason(null);
                setLastReplyKind("instruction");
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" ? step.instruction_text.en : null
                );
                setSheetOpen(true);
                void speakWithVoiceCheck(
                  step.instruction_text[guideLang],
                  guideLang
                );
              }}
              onDone={async (syncedIdx) => {
                setScreenHelpBlob(null);
                if (!activeGuide) return;
                const syncedState: EngineState = {
                  ...engineState,
                  mode: "guiding",
                  stepIndex: syncedIdx,
                };
                const result = handleUtterance(syncedState, "done", 1.0);
                applyEngineResult(syncedState, result, "done", false, "You said");
                if (!result.showTextFallback) {
                  await speakWithVoiceCheck(
                    result.reply.text,
                    result.reply.lang
                  );
                }
              }}
              onBackToGuide={(syncedIdx) => {
                setScreenHelpBlob(null);
                if (!activeGuide) {
                  returnToCurrentGuideStep();
                  return;
                }
                const step =
                  activeGuide.steps[syncedIdx] ?? activeGuide.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  mode: "guiding",
                  stepIndex: syncedIdx,
                  mismatchCount: 0,
                }));
                setSafetyReason(null);
                setLastReplyKind("instruction");
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[engineState.lang]);
                setDisplayEnglishText(
                  engineState.lang !== "en" ? step.instruction_text.en : null
                );
                setSheetOpen(true);
              }}
              onTellWhatYouSee={(syncedIdx) => {
                setScreenHelpBlob(null);
                setEngineState((prev) => ({
                  ...prev,
                  mode: "awaiting_screen",
                  stepIndex: syncedIdx,
                }));
                setSheetOpen(true);
                setDisplayText(MESSAGES.stuckPrompt[engineState.lang]);
                setDisplayEnglishText(
                  engineState.lang !== "en" ? MESSAGES.stuckPrompt.en : null
                );
                void speakWithVoiceCheck(
                  MESSAGES.stuckPrompt[engineState.lang],
                  engineState.lang
                );
              }}
            />
          </div>
        )}
      </div>
    </MotionConfig>
  );
}
