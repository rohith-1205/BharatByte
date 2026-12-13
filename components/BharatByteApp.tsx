/**
 * The BharatByte voice helper, shared by two pages:
 * - variant "home" ("/"): the elder home with a big mic and quick buttons.
 * - variant "practice" ("/practice"): simulated Swiggy / WhatsApp / Uber screens
 *   with the floating helper bubble.
 * Both use the same engine (lib/engine), speech (lib/speech), safety checks,
 * family pairing, screen help, pilot mode and 25-second silence encouragement.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Info, MicOff } from "lucide-react";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { AppHeader } from "@/components/AppHeader";
import { BottomSheet } from "@/components/BottomSheet";
import { CallConfirmCard } from "@/components/CallConfirmCard";
import { ElderBottomNav } from "@/components/ElderBottomNav";
import { ElderHome } from "@/components/ElderHome";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { HelperBubble } from "@/components/HelperBubble";
import { MyFamilySheet } from "@/components/MyFamilySheet";
import { Onboarding } from "@/components/Onboarding";
import { PhoneFrame } from "@/components/PhoneFrame";
import { PilotConsent } from "@/components/PilotConsent";
import { PilotStatusBar } from "@/components/PilotStatusBar";
import { ObserverNotesForm } from "@/components/ObserverNotesForm";
import { SafetyCard } from "@/components/SafetyCard";
import { ScreenHelp } from "@/components/ScreenHelp";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import { Settings } from "@/components/Settings";
import { SpeechDebugPanel } from "@/components/SpeechDebugPanel";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import {
  TranscriptPanel,
  type TranscriptEntry,
  type TurnProof,
  type TurnTrace,
} from "@/components/TranscriptPanel";
import {
  detectQuestionLang,
  detectUtteranceLangSource,
} from "@/lib/questionLang";
import { detectCommand } from "@/lib/commands";
import { isVoiceCallIntent, matchContactForSpeech } from "@/lib/contactMatch";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { getMe } from "@/lib/elderClient";
import {
  clearCachedFamilyGuides,
  loadCachedFamilyGuides,
  syncElderFamilyGuides,
} from "@/lib/elderGuidesCache";
import {
  clearActiveGuide,
  loadActiveGuide,
  saveActiveGuide,
} from "@/lib/activeGuide";
import {
  createInitialState,
  handleUtterance,
  handleUtteranceWithAssist,
  type EngineResult,
  type EngineState,
} from "@/lib/engine";
import { requestLlmInterpretation } from "@/lib/interpretClient";
import {
  getAllGuides,
  getGuideById,
  setFamilyGuides,
} from "@/lib/guides";
import {
  APP_DISPLAY_NAMES,
  MESSAGES,
  SCREEN_NAMES,
  formatCallConfirmTitle,
  formatCapabilitiesReply,
  formatGenericCompletion,
  formatSafetyReply,
  formatScreenConfirmReply,
  pickStartPhraseForLang,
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
import { clearHomeAiConversation } from "@/lib/homeAiConversation";
import { prepareTeachRequestText } from "@/lib/teachRequest";
import { fetchJson, wakeDatabase } from "@/lib/net";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import {
  isOutOfScopeUtterance,
  isShowMyScreenUtterance,
  isUnknownTaskReply,
  isUnsupportedIndianLanguage,
  isWhatCanYouDoUtterance,
} from "@/lib/voiceIntents";
import {
  isRecognitionSupported,
  listenOnce,
  speak,
  stopAllSpeech,
  type SpeechDebugInfo,
} from "@/lib/speech";
import { registerStopHandler, stopAllAudio } from "@/lib/stopAll";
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

const SILENCE_TIMEOUT_MS = 25_000;

const SHORT_GUIDE_TITLE: Record<string, string> = {
  swiggy_change_address: "Change address",
  whatsapp_video_call: "Video call",
  uber_book_ride: "Book ride",
};

// English subtitles for the "Try phrase" chips on the practice page.
const EXAMPLE_USER_SUBTITLES: Record<string, string> = {
  "Swiggy address maathanum": "I want to change my Swiggy address",
  "Amma-ku video call pannanum": "I want to make a video call to Amma",
  "मुझे ऑटो बुक करना है": "I want to book an auto",
};

export type AppVariant = "home" | "practice";

interface BharatByteAppProps {
  variant: AppVariant;
}

export function BharatByteApp({ variant }: BharatByteAppProps) {
  const isPractice = variant === "practice";
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [sarvamConnected, setSarvamConnected] = useState(false);
  const [llmConnected, setLlmConnected] = useState(false);
  const [visionAvailable, setVisionAvailable] = useState(false);
  const [paired, setPaired] = useState(false);
  const [disconnectedNotice, setDisconnectedNotice] = useState(false);
  const [connectedFamilyName, setConnectedFamilyName] = useState<string | null>(
    null
  );
  const [connectedSince, setConnectedSince] = useState<string | null>(null);
  // Server-backed family contacts stay in memory only and clear immediately on 401/revoke.
  const [familyContacts, setFamilyContacts] = useState<FamilyContactView[]>([]);
  const [myFamilyOpen, setMyFamilyOpen] = useState(false);
  const [pendingCallTarget, setPendingCallTarget] =
    useState<FamilyContactView | null>(null);
  const [, setFamilyGuidesRev] = useState(0);
  const [idleChoicesVisible, setIdleChoicesVisible] = useState(false);
  const [languageChoicesVisible, setLanguageChoicesVisible] = useState(false);
  // What the elder asked for when we did not know the task (redacted, max 80 chars).
  // Kept in memory only for the "Ask my family to teach me" preview; never logged.
  const [teachRequestText, setTeachRequestText] = useState<string | null>(null);
  const [homeAiQuestion, setHomeAiQuestion] = useState<string | null>(null);
  const [homeAiLang, setHomeAiLang] = useState<Lang | null>(null);
  // When the Home AI panel goes away (the elder moved on), forget that AI conversation.
  // A new unknown question that replaces the panel keeps it, so follow-ups have context.
  useEffect(() => {
    if (homeAiQuestion === null) clearHomeAiConversation();
  }, [homeAiQuestion]);
  const [browserRecognitionLang, setBrowserRecognitionLang] = useState<Lang | null>(null);
  const [nextBrowserRecognitionLang, setNextBrowserRecognitionLang] = useState<Lang | null>(null);
  const [showBrowserLanguageChoices, setShowBrowserLanguageChoices] = useState(false);
  const [screenHelpBlob, setScreenHelpBlob] = useState<Blob | null>(null);
  const [screenshotError, setScreenshotError] = useState<string | null>(null);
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
  const [uiScreen, setUiScreen] = useState<ScreenName>("phone_home");
  const [highlightTarget, setHighlightTarget] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [hasOpenedBubble, setHasOpenedBubble] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessingUtterance, setIsProcessingUtterance] = useState(false);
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

  const [speechSupported, setSpeechSupported] = useState(true);
  const [micDenied, setMicDenied] = useState(false);
  // True once Sarvam failed twice this session and speech fell back to the browser.
  const [usingBrowserVoice, setUsingBrowserVoice] = useState(false);
  const [voiceGuidanceActive, setVoiceGuidanceActive] = useState(false);
  const [voiceWindowActive, setVoiceWindowActive] = useState(false);
  const [welcomeBackVisible, setWelcomeBackVisible] = useState(false);
  const [missingVoiceLang, setMissingVoiceLang] = useState<Lang | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [displayText, setDisplayText] = useState<string>(IDLE_PROMPT.en);
  const [displayEnglishText, setDisplayEnglishText] = useState<string | null>(
    null
  );
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [lastTurnProof, setLastTurnProof] = useState<TurnProof | null>(null);
  const [activityTick, setActivityTick] = useState(0);

  const entryCounter = useRef(0);
  const lastSttSourceRef = useRef<"sarvam" | "browser">("browser");
  const lastNudgedStepRef = useRef<string | null>(null);
  const hadActiveGuideRef = useRef(false);
  const screenPickerRef = useRef<HTMLInputElement | null>(null);
  const noSpeechStreakRef = useRef(0);
  const wasPairedRef = useRef(false);
  const hasSpokenDisconnectRef = useRef(false);
  // Voice guidance safety & session guards (sync refs prevent async race conditions).
  const audioUnlockedRef = useRef(false);
  const voiceGuidanceActiveRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isListeningRef = useRef(false);
  const voiceGuidanceEpochRef = useRef(0);
  const voiceMissCountRef = useRef(0);
  const wasHiddenInVoiceSessionRef = useRef(false);
  const engineStateRef = useRef<EngineState>(engineState);
  engineStateRef.current = engineState;
  isListeningRef.current = isListening;
  const processUtteranceRef = useRef<
    | ((
        rawText: string,
        confidence: number,
        detectedLang?: Lang | null,
        usedTextFallback?: boolean,
        sttSourceArg?: "sarvam" | "browser" | "typed" | "tap"
      ) => Promise<void>)
    | null
  >(null);

  useEffect(() => {
    document.documentElement.lang = engineState.lang;
  }, [engineState.lang]);
  const pendingConfirmRef = useRef(pendingConfirm);
  pendingConfirmRef.current = pendingConfirm;
  const pendingCallTargetRef = useRef(pendingCallTarget);
  pendingCallTargetRef.current = pendingCallTarget;
  const screenHelpBlobRef = useRef(screenHelpBlob);
  screenHelpBlobRef.current = screenHelpBlob;
  const micDeniedRef = useRef(micDenied);
  micDeniedRef.current = micDenied;
  const showTextFallbackRef = useRef(showTextFallback);
  showTextFallbackRef.current = showTextFallback;
  const welcomeBackVisibleRef = useRef(welcomeBackVisible);
  welcomeBackVisibleRef.current = welcomeBackVisible;

  const interruptSpeechAndListening = useCallback(() => {
    voiceGuidanceEpochRef.current += 1;
    isSpeakingRef.current = false;
    setIsListening(false);
    setVoiceWindowActive(false);
    setInterimCaption("");
    setAudioLevel(0);
    stopAllAudio();
  }, []);

  const stopVoiceGuidanceSession = useCallback(() => {
    interruptSpeechAndListening();
    voiceGuidanceActiveRef.current = false;
    wasHiddenInVoiceSessionRef.current = false;
    setVoiceGuidanceActive(false);
    setWelcomeBackVisible(false);
  }, [interruptSpeechAndListening]);

  const speakWithVoiceCheck = useCallback(
    async (text: string, lang: Lang) => {
      setMissingVoiceLang(null);
      isSpeakingRef.current = true;
      try {
        await speak(text, lang, {
          onMissingVoice: () => {
            setMissingVoiceLang(lang);
          },
          onSarvamSessionFallback: () => {
            setUsingBrowserVoice(true);
          },
        });
      } finally {
        isSpeakingRef.current = false;
      }
    },
    []
  );

  // Clears paired contacts, family guides cache, and any active family guide right away.
  // When triggered remotely (family revoked or deleted elder), shows "Not connected" and speaks once.
  const clearPairedConnectionState = useCallback(
    (notifyDisconnect: boolean) => {
      const current = engineStateRef.current;
      const activeGuide = current.guideId ? getGuideById(current.guideId) : null;
      const isFamilyOrRemovedGuide =
        Boolean(current.guideId) &&
        (!activeGuide || activeGuide.source === "family");
      const wasPaired = wasPairedRef.current;
      const shouldSpeakNotice = notifyDisconnect && wasPaired;

      wasPairedRef.current = false;
      setPaired(false);
      setConnectedFamilyName(null);
      setConnectedSince(null);
      setFamilyContacts([]);
      setPendingCallTarget(null);
      setTeachRequestText(null);
      setHomeAiQuestion(null);
      setMyFamilyOpen(false);
      setFamilyGuides([]);
      clearCachedFamilyGuides();
      setFamilyGuidesRev((n) => n + 1);

      if (
        isFamilyOrRemovedGuide ||
        ((notifyDisconnect || wasPaired) && current.mode === "handoff")
      ) {
        hadActiveGuideRef.current = false;
        clearActiveGuide();
        const reset = createInitialState(current.lang);
        engineStateRef.current = reset;
        setEngineState(reset);
        setUiScreen("phone_home");
        setHighlightTarget(null);
        setDisplayText(IDLE_PROMPT[current.lang]);
        setDisplayEnglishText(current.lang !== "en" ? IDLE_PROMPT.en : null);
      }

      if (shouldSpeakNotice) {
        setDisconnectedNotice(true);
        if (!hasSpokenDisconnectRef.current) {
          hasSpokenDisconnectRef.current = true;
          void speakWithVoiceCheck(
            MESSAGES.noLongerConnectedSpoken[current.lang],
            current.lang
          );
        }
      } else {
        setDisconnectedNotice(false);
      }
    },
    [speakWithVoiceCheck]
  );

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
      // Load cached family guides before checking activeGuide so reloading or
      // resuming a family-taught guide always resolves the guide definition.
      const cachedAtStart = loadCachedFamilyGuides();
      if (cachedAtStart.length > 0) {
        setFamilyGuides(cachedAtStart);
        setFamilyGuidesRev((n) => n + 1);
      }

      const params = new URLSearchParams(window.location.search);
      // The speech debug panel and OCR word list appear only with ?debug=1.
      setDebugEnabled(params.get("debug") === "1");

      const restored = loadActiveGuide();
      const restoredGuide = restored ? getGuideById(restored.guideId) : null;
      const isResumeLaunch = params.get("resume") === "1";
      const isStuckLaunch = params.get("stuck") === "1";
      if (
        (!isPractice || isResumeLaunch || isStuckLaunch) &&
        restored &&
        restoredGuide
      ) {
        const guideLang =
          restoredGuide.source === "family" && restoredGuide.languages?.[0]
            ? restoredGuide.languages[0]
            : restored.lang;
        const safeIdx = Math.max(
          0,
          Math.min(restored.stepIndex, restoredGuide.steps.length - 1)
        );
        const restoredStep = restoredGuide.steps[safeIdx];

        hadActiveGuideRef.current = true;
        setEngineState({
          ...createInitialState(guideLang),
          mode: isStuckLaunch ? "awaiting_screen" : "guiding",
          guideId: restoredGuide.guide_id,
          stepIndex: safeIdx,
        });
        setUiScreen(restoredStep.screen);
        setHighlightTarget(restoredStep.target);
        setDisplayText(
          isStuckLaunch
            ? MESSAGES.stuckPrompt[guideLang]
            : restoredStep.instruction_text[guideLang]
        );
        setDisplayEnglishText(
          guideLang !== "en" && restoredGuide.source !== "family"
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

    void fetchJson("/api/status", { cache: "no-store" })
      .then(({ response, body }) => {
        const data = body as {
          sarvam?: boolean;
          llm?: boolean;
          vision?: boolean;
        } | null;
        if (!response?.ok || !data) return;
        const sarvamOn = Boolean(data.sarvam);
        setSarvamConnected(sarvamOn);
        setLlmConnected(Boolean(data.llm));
        setVisionAvailable(Boolean(data.llm && data.vision));
        setDebugInfo((prev) => ({
          ...prev,
          speechMode: sarvamOn ? "sarvam" : "browser",
        }));
      })
      .catch(() => {
        setSarvamConnected(false);
        setVisionAvailable(false);
      });

    let elderCheckCancelled = false;
    void getMe().then((res) => {
      if (elderCheckCancelled) return;
      if (res.ok) {
        wasPairedRef.current = true;
        hasSpokenDisconnectRef.current = false;
        setDisconnectedNotice(false);
        setPaired(true);
        setConnectedFamilyName(res.data.familyName);
        setConnectedSince(res.data.pairedAt ?? null);
        setFamilyContacts(res.data.contacts ?? []);
        return;
      }

      if (
        res.status === 401 ||
        res.code === "unauthorized" ||
        res.code === "not_configured"
      ) {
        clearPairedConnectionState(false);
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

    const handlePageHide = () => {
      interruptSpeechAndListening();
    };
    const handleBeforeUnload = () => {
      interruptSpeechAndListening();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        // Release microphone and stop audio immediately before any app switch takes over.
        interruptSpeechAndListening();
        const cur = engineStateRef.current;
        if (
          voiceGuidanceActiveRef.current &&
          (cur.mode === "guiding" || cur.mode === "awaiting_screen")
        ) {
          wasHiddenInVoiceSessionRef.current = true;
          setWelcomeBackVisible(true);
        }
      } else if (document.visibilityState === "visible") {
        if (wasHiddenInVoiceSessionRef.current) {
          wasHiddenInVoiceSessionRef.current = false;
          setWelcomeBackVisible(true);
        }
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
      unregisterStopSpeech();
    };
  }, [clearPairedConnectionState, interruptSpeechAndListening, isPractice]);

  const syncFamilyGuides = useCallback(async () => {
    const outcome = await syncElderFamilyGuides();
    if (outcome.status === "revoked") {
      clearPairedConnectionState(true);
      return;
    }
    setFamilyGuidesRev((n) => n + 1);
  }, [clearPairedConnectionState]);

  // Load cached family guides offline-first, sync from server on mount, every
  // 60 seconds while visible, and immediately whenever returning to the tab.
  useEffect(() => {
    if (!paired) {
      setFamilyGuides([]);
      return;
    }

    let cancelled = false;

    const cachedAtStart = loadCachedFamilyGuides();
    if (cachedAtStart.length > 0) {
      setFamilyGuides(cachedAtStart);
      setFamilyGuidesRev((n) => n + 1);
    }

    const runSync = async (checkMe: boolean) => {
      const [guidesOutcome, meOutcome] = await Promise.all([
        syncElderFamilyGuides(),
        checkMe ? getMe() : Promise.resolve(null),
      ]);
      if (cancelled) return;

      if (guidesOutcome.status === "revoked") {
        clearPairedConnectionState(true);
        return;
      }

      if (meOutcome) {
        if (
          !meOutcome.ok &&
          (meOutcome.status === 401 || meOutcome.code === "unauthorized")
        ) {
          clearPairedConnectionState(true);
          return;
        }
        if (meOutcome.ok) {
          setConnectedFamilyName(meOutcome.data.familyName);
          setConnectedSince(meOutcome.data.pairedAt ?? null);
          setFamilyContacts(meOutcome.data.contacts ?? []);
        }
      }

      setFamilyGuidesRev((n) => n + 1);
    };

    void runSync(false);

    const intervalId = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      void runSync(true);
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState !== "hidden") {
        void runSync(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [clearPairedConnectionState, paired]);

  // Persist the active guide and step for 30 minutes across Android Share Target hops.
  useEffect(() => {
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
    engineState.guideId,
    engineState.lang,
    engineState.mode,
    engineState.stepIndex,
  ]);

  const nextEntryId = useCallback((): string => {
    entryCounter.current += 1;
    return `entry-${entryCounter.current}`;
  }, []);

  // Sync accessible 1.25x text-scale attribute and document language on <html> whenever UI language or largerText changes.
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute(
        "data-larger-text",
        prefs.largerText ? "true" : "false"
      );
      document.documentElement.lang = engineState.lang;
    }
  }, [prefs.largerText, engineState.lang]);

  // Gently encourage the user if silent for 25 seconds while guiding (once per step, never overwrites step text).
  useEffect(() => {
    if (engineState.mode !== "guiding" || isListening) {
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
      const guideLang = engineState.guideLang ?? engineState.lang;
      const nudgeText = SILENCE_NUDGE[guideLang];
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: nudgeText,
          englishSubtitle:
            guideLang !== "en" ? SILENCE_NUDGE.en : null,
          lang: guideLang,
        },
      ]);
      void speakWithVoiceCheck(nudgeText, guideLang);
    }, SILENCE_TIMEOUT_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [
    engineState.mode,
    engineState.guideId,
    engineState.guideLang,
    engineState.stepIndex,
    engineState.lang,
    isListening,
    activityTick,
    nextEntryId,
    speakWithVoiceCheck,
  ]);

  function applyLanguage(lang: Lang) {
    stopAllAudio();
    setIsListening(false);
    setMissingVoiceLang(null);
    setLanguageChoicesVisible(false);
    setActivityTick((n) => n + 1);
    const curActive = engineState.guideId
      ? getGuideById(engineState.guideId)
      : null;
    const explicitGuideLang =
      engineState.mode === "idle"
        ? null
        : curActive?.source === "family" && curActive.languages?.[0]
          ? curActive.languages[0]
          : lang;
    setEngineState((prev) => ({ ...prev, lang, guideLang: explicitGuideLang }));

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
        const displayLang =
          active?.source === "family" && active.languages?.[0]
            ? active.languages[0]
            : lang;
        setDisplayText(step.instruction_text[displayLang]);
        setDisplayEnglishText(
          displayLang !== "en" && active?.source !== "family"
            ? step.instruction_text.en
            : null
        );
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
    proof?: TurnProof
  ) {
    const safeUserText = redact(rawText).trim();
    const trace = buildTurnTrace(prevState, result, safeUserText);
    const replyEnglish = resolveEnglishReplySubtitle(
      result,
      safeUserText
    );
    const computedUserSub = EXAMPLE_USER_SUBTITLES[safeUserText] ?? null;

    engineStateRef.current = result.state;
    setEngineState(result.state);
    setSafetyReason(result.safetyReason ?? null);
    if (result.safetyReason) setScamFlagged(true);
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
    setLastTurnProof(proof ?? null);
    setLanguageChoicesVisible(false);
    if (result.reply.text !== MESSAGES.unknownTask[result.reply.lang]) {
      setIdleChoicesVisible(false);
      setHomeAiQuestion(null);
    }

    setEntries((prev) => {
      const next = [...prev];
      if (safeUserText) {
        next.push({
          id: nextEntryId(),
          speaker: "user",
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
        proof,
      });
      return next;
    });
  }

  async function processUtterance(
    rawText: string,
    confidence: number,
    detectedLang: Lang | null = null,
    usedTextFallback = false,
    sttSourceArg?: "sarvam" | "browser" | "typed" | "tap"
  ) {
    stopAllAudio();
    setListenNotice(null);
    setActivityTick((n) => n + 1);
    const turnStartedAt =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    const safeInput = redact(rawText).trim();
    const effectiveStt = sttSourceArg ?? (usedTextFallback ? "typed" : "tap");
    const langSource = detectUtteranceLangSource(safeInput, detectedLang);
    const makeProof = (
      route: TurnProof["route"] = "rule"
    ): TurnProof => ({
      route,
      langSource,
      sttSource: effectiveStt,
      latencyMs: Math.max(
        1,
        Math.round(
          (typeof performance !== "undefined"
            ? performance.now()
            : Date.now()) - turnStartedAt
        )
      ),
    });

    const safetyPreview = safeInput ? checkSafety(safeInput) : { risky: false };
    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      isShowMyScreenUtterance(safeInput)
    ) {
      setLanguageChoicesVisible(false);
      setLastHeardText(null);
      screenPickerRef.current?.click();
      return;
    }

    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      isUnsupportedIndianLanguage(safeInput)
    ) {
      const replyText = MESSAGES.unsupportedLanguageReply.en;
      const proof = makeProof("rule");
      setIdleChoicesVisible(false);
      setLanguageChoicesVisible(true);
      setTeachRequestText(null);
      setHomeAiQuestion(null);
      setLastHeardText(null);
      setDisplayText(replyText);
      setDisplayEnglishText(null);
      setLastTurnProof(proof);
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: replyText,
          englishSubtitle: null,
          lang: "en",
          proof,
        },
      ]);
      await speakWithVoiceCheck(replyText, "en");
      return;
    }

    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      isWhatCanYouDoUtterance(safeInput)
    ) {
      const replyLang = detectQuestionLang(
        safeInput,
        engineStateRef.current.lang,
        detectedLang
      );
      const guides = getAllGuides();
      const capText = formatCapabilitiesReply(
        replyLang,
        guides.map((g) => g.title[replyLang] || g.title.en)
      );
      const capEn =
        replyLang !== "en"
          ? formatCapabilitiesReply(
              "en",
              guides.map((g) => g.title.en)
            )
          : null;
      const proof = makeProof("rule");
      setEngineState((prev) => ({
        ...prev,
        mode: "idle",
        guideLang: null,
        guideId: null,
        stepIndex: 0,
        mismatchCount: 0,
      }));
      setSafetyReason(null);
      setUiScreen("phone_home");
      setHighlightTarget(null);
      setLanguageChoicesVisible(false);
      setIdleChoicesVisible(true);
      setTeachRequestText(null);
      setHomeAiQuestion(null);
      setDisplayText(capText);
      setDisplayEnglishText(capEn);
      setLastTurnProof(proof);
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "user",
          text: safeInput,
          englishSubtitle: EXAMPLE_USER_SUBTITLES[safeInput] ?? null,
          lang: replyLang,
        },
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: capText,
          englishSubtitle: capEn,
          lang: replyLang,
          proof,
        },
      ]);
      await speakWithVoiceCheck(capText, replyLang);
      return;
    }

    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      (engineState.mode === "idle" || engineState.mode === "done") &&
      isOutOfScopeUtterance(safeInput)
    ) {
      const replyLang = detectQuestionLang(
        safeInput,
        engineStateRef.current.lang,
        detectedLang
      );
      const replyText = MESSAGES.scopeReply[replyLang];
      const replyEn = replyLang !== "en" ? MESSAGES.scopeReply.en : null;
      const proof = makeProof("rule");
      setEngineState((prev) => ({
        ...prev,
        mode: "idle",
        guideLang: null,
        guideId: null,
        stepIndex: 0,
        mismatchCount: 0,
      }));
      setSafetyReason(null);
      setUiScreen("phone_home");
      setHighlightTarget(null);
      setLanguageChoicesVisible(false);
      setIdleChoicesVisible(true);
      setTeachRequestText(null);
      setHomeAiQuestion(redact(safeInput).replace(/\s+/g, " ").trim().slice(0, 200));
      setHomeAiLang(replyLang);
      setDisplayText(replyText);
      setDisplayEnglishText(replyEn);
      setLastTurnProof(proof);
      setEntries((prev) => [
        ...prev,
        {
          id: nextEntryId(),
          speaker: "user",
          text: safeInput,
          englishSubtitle: EXAMPLE_USER_SUBTITLES[safeInput] ?? null,
          lang: replyLang,
        },
        {
          id: nextEntryId(),
          speaker: "assistant",
          text: replyText,
          englishSubtitle: replyEn,
          lang: replyLang,
          proof,
        },
      ]);
      await speakWithVoiceCheck(replyText, replyLang);
      return;
    }

    if (
      !safetyPreview.risky &&
      confidence >= 0.5 &&
      isVoiceCallIntent(safeInput)
    ) {
      const replyLang = detectQuestionLang(
        safeInput,
        engineStateRef.current.lang,
        detectedLang
      );
      setPendingCallTarget(null);
      if (!paired) {
        setMyFamilyOpen(true);
        await speakWithVoiceCheck(
          MESSAGES.connectHelpUnpaired[replyLang],
          replyLang
        );
        return;
      }
      const matchedContact = matchContactForSpeech(safeInput, familyContacts);
      if (matchedContact) {
        const prompt = formatCallConfirmTitle(
          replyLang,
          matchedContact.name,
          matchedContact.relation
        );
        pendingCallTargetRef.current = matchedContact;
        setPendingCallTarget(matchedContact);
        voiceGuidanceActiveRef.current = false;
        setVoiceGuidanceActive(false);
        setWelcomeBackVisible(false);
        setDisplayText(prompt);
        setDisplayEnglishText(null);
        await speakWithVoiceCheck(prompt, replyLang);
        return;
      }
      setMyFamilyOpen(true);
      await speakWithVoiceCheck(
        MESSAGES.callUnknownContactPrompt[replyLang],
        replyLang
      );
      return;
    }

    const liveState = engineStateRef.current;
    const prevState = liveState;
    const prevMode = liveState.mode;
    setIsProcessingUtterance(true);
    let rawResult: EngineResult;
    try {
      rawResult = await handleUtteranceWithAssist(
        liveState,
        rawText,
        confidence,
        detectedLang,
        requestLlmInterpretation
      );
    } finally {
      setIsProcessingUtterance(false);
    }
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

    const proof = makeProof(
      result.routeReason ?? (result.usedAiAssist ? "AI" : "rule")
    );

    if (isUnknownTask) {
      // Keep the (redacted, safety-checked) request in memory only; it is shown and sent
      // only on a paired phone after the elder taps Send. Pairing is checked when rendering,
      // so the option still appears if the pairing check finishes after the elder spoke.
      setTeachRequestText(prepareTeachRequestText(rawText));
      setHomeAiQuestion(redact(rawText).replace(/\s+/g, " ").trim().slice(0, 200));
      setHomeAiLang(result.reply.lang);
      setLastHeardText(null);
      setIdleChoicesVisible(true);
      applyEngineResult(prevState, result, "", proof);
    } else {
      setTeachRequestText(null);
      setHomeAiQuestion(null);
      applyEngineResult(prevState, result, rawText, proof);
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
      const canContinueVoiceSession =
        voiceGuidanceActiveRef.current &&
        (result.state.mode === "guiding" ||
          result.state.mode === "awaiting_screen");
      if (canContinueVoiceSession) {
        await speakStepAndListenIfGuided(
          result.reply.text,
          result.reply.lang,
          voiceGuidanceEpochRef.current
        );
      } else {
        if (
          result.state.mode === "done" ||
          result.state.mode === "safety" ||
          result.state.mode === "handoff" ||
          result.state.mode === "idle"
        ) {
          voiceGuidanceActiveRef.current = false;
          setVoiceGuidanceActive(false);
          setWelcomeBackVisible(false);
        }
        await speakWithVoiceCheck(result.reply.text, result.reply.lang);
      }
    }
  }

  function canOpenVoiceGuidanceWindow(): boolean {
    if (!audioUnlockedRef.current || !voiceGuidanceActiveRef.current) return false;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return false;
    }
    const cur = engineStateRef.current;
    if (cur.mode !== "guiding" && cur.mode !== "awaiting_screen") return false;
    if (isSpeakingRef.current || isListeningRef.current) return false;
    if (
      pendingConfirmRef.current ||
      pendingCallTargetRef.current ||
      screenHelpBlobRef.current ||
      welcomeBackVisibleRef.current
    ) {
      return false;
    }
    if (micDeniedRef.current || showTextFallbackRef.current) return false;
    return true;
  }

  async function speakStepAndListenIfGuided(
    text: string,
    lang: Lang,
    expectedEpoch: number
  ) {
    await speakWithVoiceCheck(text, lang);
    if (expectedEpoch !== voiceGuidanceEpochRef.current) return;
    if (canOpenVoiceGuidanceWindow()) {
      await openVoiceGuidanceWindow(expectedEpoch);
    }
  }

  async function openVoiceGuidanceWindow(expectedEpoch: number) {
    if (expectedEpoch !== voiceGuidanceEpochRef.current) return;
    if (!canOpenVoiceGuidanceWindow()) return;

    setVoiceWindowActive(true);
    setIsListening(true);
    setListenNotice(null);
    setInterimCaption("");
    setAudioLevel(0);
    setListeningMode(
      sarvamConnected && !usingBrowserVoice ? "sarvam" : "browser"
    );

    let denied = false;
    const { text, detectedLang, reason, source } = await listenOnce(
      engineStateRef.current.lang,
      {
        noSpeechTimeoutMs: 7000,
        onPermissionDenied: () => {
          denied = true;
          micDeniedRef.current = true;
          setMicDenied(true);
          setShowTextFallback(true);
          stopVoiceGuidanceSession();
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
        onDebug: (partial) => {
          setDebugInfo((prev) => ({ ...prev, ...partial }));
        },
      }
    );

    setIsListening(false);
    setVoiceWindowActive(false);
    setInterimCaption("");
    setAudioLevel(0);

    if (
      denied ||
      expectedEpoch !== voiceGuidanceEpochRef.current ||
      (typeof document !== "undefined" &&
        document.visibilityState === "hidden") ||
      !voiceGuidanceActiveRef.current ||
      pendingCallTargetRef.current ||
      pendingConfirmRef.current
    ) {
      return;
    }

    const safeFinal = redact(text).trim();
    if (reason === "no_speech" || !safeFinal) {
      // Silence closes the 7s window quietly; 2 misses stop and offer Type instead.
      voiceMissCountRef.current += 1;
      voiceGuidanceActiveRef.current = false;
      setVoiceGuidanceActive(false);
      if (voiceMissCountRef.current >= 2) {
        stopVoiceGuidanceSession();
        setShowTextFallback(true);
      }
      return;
    }

    const activeSource =
      source ?? (sarvamConnected && !usingBrowserVoice ? "sarvam" : "browser");
    lastSttSourceRef.current = activeSource;

    // Scam safety always overrides voice guidance immediately and never re-opens mic.
    if (checkSafety(safeFinal).risky) {
      stopVoiceGuidanceSession();
      await (processUtteranceRef.current ?? processUtterance)(
        safeFinal,
        1.0,
        detectedLang ?? null,
        false,
        activeSource
      );
      return;
    }

    const cmd = detectCommand(safeFinal);
    const allowedWindowCommands = new Set([
      "done",
      "repeat",
      "simplify",
      "back",
      "help",
      "exit",
    ]);

    if (!cmd || !allowedWindowCommands.has(cmd)) {
      voiceMissCountRef.current += 1;
      voiceGuidanceActiveRef.current = false;
      setVoiceGuidanceActive(false);
      if (voiceMissCountRef.current >= 2) {
        stopVoiceGuidanceSession();
        setShowTextFallback(true);
      }
      return;
    }

    voiceMissCountRef.current = 0;
    if (cmd === "exit" || cmd === "help") {
      voiceGuidanceActiveRef.current = false;
      setVoiceGuidanceActive(false);
      setWelcomeBackVisible(false);
    }

    await (processUtteranceRef.current ?? processUtterance)(
      safeFinal,
      1.0,
      detectedLang ?? null,
      false,
      activeSource
    );
  }

  processUtteranceRef.current = processUtterance;

  function handleStartVoiceGuidance() {
    const cur = engineStateRef.current;
    if (cur.mode !== "guiding" && cur.mode !== "awaiting_screen") return;

    audioUnlockedRef.current = true;
    interruptSpeechAndListening();
    wasHiddenInVoiceSessionRef.current = false;
    setWelcomeBackVisible(false);
    voiceGuidanceActiveRef.current = true;
    setVoiceGuidanceActive(true);

    const active = cur.guideId ? getGuideById(cur.guideId) : null;
    const step = active ? (active.steps[cur.stepIndex] ?? active.steps[0]) : null;
    const speakLang =
      active?.source === "family" && active.languages?.[0]
        ? active.languages[0]
        : cur.guideLang ?? cur.lang;
    const textToSpeak = step ? step.instruction_text[speakLang] : displayText;
    const ep = voiceGuidanceEpochRef.current;
    void speakStepAndListenIfGuided(textToSpeak, speakLang, ep);
  }

  function handleStopListening() {
    audioUnlockedRef.current = true;
    stopVoiceGuidanceSession();
  }

  function handleWelcomeBackTap() {
    audioUnlockedRef.current = true;
    wasHiddenInVoiceSessionRef.current = false;
    welcomeBackVisibleRef.current = false;
    setWelcomeBackVisible(false);
    const ep = ++voiceGuidanceEpochRef.current;
    void openVoiceGuidanceWindow(ep);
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
    audioUnlockedRef.current = true;
    if (isSpeakingRef.current || isListening) {
      // Tapping the mic always interrupts speech and listening immediately.
      stopVoiceGuidanceSession();
      return;
    }

    if (!speechSupported && !sarvamConnected) {
      setShowTextFallback(true);
      return;
    }

    interruptSpeechAndListening();
    setMicDenied(false);
    setPendingConfirm(null);
    setListenNotice(null);
    setInterimCaption("");
    setAudioLevel(0);
    setListeningMode(sarvamConnected && !usingBrowserVoice ? "sarvam" : "browser");
    setIsListening(true);

    let denied = false;
    const browserLang = nextBrowserRecognitionLang ?? browserRecognitionLang ?? engineState.lang;
    setNextBrowserRecognitionLang(null);
    const { text, confidence, detectedLang, reason, source } = await listenOnce(
      engineState.lang,
      {
        browserLang,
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
      setShowBrowserLanguageChoices(source === "browser");
      noSpeechStreakRef.current += 1;
      if (noSpeechStreakRef.current >= 2) {
        setShowTextFallback(true);
        setListenNotice(MESSAGES.retryLowConfidence[engineState.lang]);
      } else {
        setListenNotice(
          (prev) =>
            prev ||
            MESSAGES.cannotHearMic[engineState.lang]
        );
      }
      return;
    }

    const activeSource =
      source ?? (sarvamConnected && !usingBrowserVoice ? "sarvam" : "browser");
    lastSttSourceRef.current = activeSource;

    const safeFinal = redact(text).trim();
    if (safeFinal) {
      setShowBrowserLanguageChoices(false);
      if (activeSource === "browser") setBrowserRecognitionLang(browserLang);
      noSpeechStreakRef.current = 0;
      setListenNotice(null);
      setLastHeardText(safeFinal);
      setHeardLang(detectedLang ?? engineState.lang);
    } else {
      setShowBrowserLanguageChoices(source === "browser");
      noSpeechStreakRef.current += 1;
      if (noSpeechStreakRef.current >= 2) {
        setShowTextFallback(true);
      }
    }

    if (safeFinal && confidence >= 0.5 && confidence <= 0.75) {
      setPendingConfirm({
        text: safeFinal,
        confidence,
        detectedLang: detectedLang ?? null,
      });
      return;
    }

    await processUtterance(
      safeFinal,
      confidence,
      detectedLang ?? null,
      false,
      activeSource
    );
  }

  async function handleConfirmPending() {
    if (!pendingConfirm) return;
    const confirmed = pendingConfirm;
    setPendingConfirm(null);
    await processUtterance(
      confirmed.text,
      1.0,
      confirmed.detectedLang,
      false,
      lastSttSourceRef.current
    );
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
    stopVoiceGuidanceSession();
    setActivityTick((n) => n + 1);
  }

  function handleShareScreenshot(file: File) {
    // Process screenshots locally via tesseract.js OCR — never call /api/vision.
    stopVoiceGuidanceSession();
    setScreenshotError(null);
    setScreenHelpBlob(file);
    if (paired) {
      void syncFamilyGuides();
    }
  }

  function handleOpenMyFamily() {
    stopAllAudio();
    setPendingCallTarget(null);
    setMyFamilyOpen(true);
    void speakWithVoiceCheck(
      MESSAGES.myFamilyTitle[engineState.lang],
      engineState.lang
    );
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
    const guideLang =
      active.source === "family" && active.languages?.[0]
        ? active.languages[0]
        : engineState.guideLang ?? engineState.lang;
    setEngineState((prev) => ({
      ...prev,
      guideLang,
      mode: "guiding",
      mismatchCount: 0,
    }));
    setSafetyReason(null);
    setUiScreen(step.screen);
    setHighlightTarget(step.target);
    setDisplayText(step.instruction_text[guideLang]);
    setDisplayEnglishText(
      guideLang !== "en" && active.source !== "family"
        ? step.instruction_text.en
        : null
    );
    setActivityTick((n) => n + 1);
  }

  function handleSelectGuideChip(guideId: string) {
    stopAllAudio();
    voiceMissCountRef.current = 0;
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
    setEngineState((prev) => ({
      ...prev,
      guideLang,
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
      guideLang !== "en" && selected.source !== "family"
        ? firstStep.instruction_text.en
        : null
    );
    setSheetOpen(true);
    setActivityTick((n) => n + 1);
    void speakWithVoiceCheck(firstStep.instruction_text[guideLang], guideLang);
  }

  function handleWhatCanYouHelpWith() {
    stopAllAudio();
    setTeachRequestText(null);
    setHomeAiQuestion(null);
    if (paired) {
      void syncFamilyGuides();
    }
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
    stopVoiceGuidanceSession();
    voiceMissCountRef.current = 0;
    clearActiveGuide();
    hadActiveGuideRef.current = false;
    lastNudgedStepRef.current = null;
    noSpeechStreakRef.current = 0;
    setIdleChoicesVisible(false);
    setLanguageChoicesVisible(false);
    setTeachRequestText(null);
    setHomeAiQuestion(null);
    setEngineState(createInitialState(prefs.lang));
    setSafetyReason(null);
    setScamFlagged(false);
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
    setLastTurnProof(null);
    setActivityTick((n) => n + 1);
  }

  // A scam alert could not be sent: show the family hand-off card instead.
  function handleSafetyFallbackToHandoff() {
    setScamFlagged(true);
    setEngineState((prev) => ({
      ...prev,
      mode: "handoff",
      mismatchCount: 0,
    }));
  }

  const activeGuide = engineState.guideId
    ? getGuideById(engineState.guideId)
    : null;
  const currentStep = activeGuide
    ? (activeGuide.steps[engineState.stepIndex] ?? activeGuide.steps[0])
    : null;

  const isFamilyGuide = activeGuide?.source === "family";
  const familyBadge = isFamilyGuide
    ? connectedFamilyName
      ? `Taught by ${connectedFamilyName}`
      : "Taught by your family"
    : null;
  const activeAppName = activeGuide
    ? (activeGuide.app_name ?? APP_DISPLAY_NAMES[activeGuide.app_id] ?? activeGuide.app_id)
    : "Phone";
  const activeLang = engineState.guideLang ?? engineState.lang;
  const activeHandoffStepName =
    isFamilyGuide && activeGuide
      ? activeGuide.title[activeLang]
      : currentStep
        ? SCREEN_NAMES[currentStep.screen][activeLang]
        : SCREEN_NAMES[uiScreen][activeLang];
  const useGenericCompletion =
    Boolean(activeGuide) && (isFamilyGuide || !isPractice);
  const familyCompletionMessage =
    useGenericCompletion && activeGuide
      ? formatGenericCompletion(
          activeLang,
          activeGuide.title[activeLang],
          activeAppName
        )
      : undefined;
  const familyCompletionActionLabel = useGenericCompletion
    ? "Back to home"
    : undefined;
  const shortTask = activeGuide
    ? (SHORT_GUIDE_TITLE[activeGuide.guide_id] ??
      activeGuide.title[engineState.lang] ??
      "Guide")
    : "Helper";
  const completionStartPhrase = pickStartPhraseForLang(
    activeGuide?.start_phrases,
    activeLang
  );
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
  const activeGuideLang =
    isFamilyGuide && activeGuide?.languages?.[0]
      ? activeGuide.languages[0]
      : engineState.lang;
  const sheetInstructionText =
    isGuideActive &&
      currentStep &&
      (!displayText || displayText === IDLE_PROMPT[engineState.lang])
      ? currentStep.instruction_text[activeGuideLang]
      : displayText;
  const sheetEnglishText =
    isGuideActive &&
      currentStep &&
      activeGuideLang !== "en" &&
      !isFamilyGuide &&
      (!displayEnglishText || displayEnglishText === IDLE_PROMPT.en)
      ? currentStep.instruction_text.en
      : displayEnglishText;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-page text-ink">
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
            sarvamConnected={sarvamConnected && !usingBrowserVoice}
            paired={paired}
            contacts={paired ? familyContacts : []}
            onSave={(updated) => {
              setPrefs(updated);
              if (!updated.voiceGuidance) {
                stopVoiceGuidanceSession();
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

        <AppHeader
          lang={engineState.lang}
          connectedFamilyName={paired ? connectedFamilyName : null}
          onSelectLang={applyLanguage}
        />

        {isPractice ? (
          <main className="pb-bottom-nav mx-auto w-full max-w-[1120px] px-4 py-6 sm:px-6">
            {/* Practice page heading */}
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-1">
                <h1 className="font-display text-[calc(30px*var(--text-scale))] font-bold text-primary">
                  Practice screens
                </h1>
                <p className="type-body font-medium text-muted">
                  Simulated app screens for trying BharatByte safely. No real
                  accounts are used.
                </p>
              </div>
              <Link
                href="/"
                className="inline-flex min-h-[60px] items-center gap-2 rounded-control border border-primary bg-surface px-4 py-2 text-[20px] font-bold text-primary hover:bg-page"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                <span>Back to home</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Left: the simulated phone with the helper bubble and sheets */}
              <div className="w-full space-y-4 lg:col-span-5">
                <SectionErrorBoundary
                  lang={engineState.lang}
                  sectionLabel="Guide"
                  onReset={handleRestart}
                >
                  <PhoneFrame
                  screen={uiScreen}
                  highlightTarget={highlightTarget}
                  contextLabel={phoneContextLabel}
                  subtitleLabel={
                    isFamilyGuide
                      ? `${activeAppName} · on your phone`
                      : "Practice screen, no real account"
                  }
                  appName={activeAppName}
                  familyBadge={familyBadge}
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
                          lang={activeLang}
                          stepIndex={engineState.stepIndex}
                          totalSteps={activeGuide ? activeGuide.steps.length : 0}
                          instructionText={sheetInstructionText}
                          englishSubtitle={sheetEnglishText}
                          targetWord={currentStep?.target_words?.[0] ?? null}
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
                          usingBrowserVoice={usingBrowserVoice}
                          voiceGuidanceEnabled={Boolean(prefs.voiceGuidance)}
                          voiceGuidanceActive={voiceGuidanceActive}
                          voiceWindowActive={voiceWindowActive}
                          welcomeBackVisible={welcomeBackVisible}
                          micDenied={micDenied}
                          proofMode={Boolean(prefs.proofMode)}
                          lastTurnProof={lastTurnProof}
                          showGuideChips={
                            idleChoicesVisible && engineState.mode === "idle"
                          }
                          showLanguageButtons={languageChoicesVisible}
                          onSelectLanguage={applyLanguage}
                          teachRequestText={paired ? teachRequestText : null}
                          contacts={paired ? familyContacts : []}
                          familyBadge={familyBadge}
                          visionAvailable={visionAvailable}
                          isReadingScreenshot={false}
                          screenshotError={screenshotError}
                          onShareScreenshot={(file) =>
                            handleShareScreenshot(file)
                          }
                          onCollapse={() => setSheetOpen(false)}
                          onMicTap={() => void handleMicTap()}
                          onStartVoiceGuidance={handleStartVoiceGuidance}
                          onStopListening={handleStopListening}
                          onWelcomeBackTap={handleWelcomeBackTap}
                          onDone={() => {
                            audioUnlockedRef.current = true;
                            void processUtterance("done", 1.0);
                          }}
                          onRepeat={() => {
                            audioUnlockedRef.current = true;
                            void processUtterance("repeat", 1.0);
                          }}
                          onSimplify={() => {
                            audioUnlockedRef.current = true;
                            void processUtterance("simpler", 1.0);
                          }}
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
                            lang={activeLang}
                            reason={safetyReason}
                            paired={paired}
                            guideId={engineState.guideId}
                            stepId={currentStep?.step_id ?? null}
                            onContinue={returnToCurrentGuideStep}
                            onFallbackToHandoff={handleSafetyFallbackToHandoff}
                          />
                        )}

                        {engineState.mode === "handoff" && (
                          <FamilyHandoff
                            key="family-handoff"
                            lang={activeLang}
                            appName={activeAppName}
                            stepName={activeHandoffStepName}
                            situation={scamFlagged ? "scam" : "stuck"}
                            paired={paired}
                            guideId={engineState.guideId}
                            stepId={currentStep?.step_id ?? null}
                            contacts={paired ? familyContacts : []}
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
                            lang={activeLang}
                            stepCount={activeGuide?.steps.length}
                            startPhrase={completionStartPhrase}
                            message={familyCompletionMessage}
                            actionLabel={familyCompletionActionLabel}
                            onRestart={handleRestart}
                          />
                        )}
                      </AnimatePresence>
                    </>
                  )}
                  />
                </SectionErrorBoundary>

                {!speechSupported && (
                  <section
                    aria-label="Browser voice notice"
                    className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-soft"
                  >
                    <div className="flex items-start gap-3">
                      <Info
                        className="mt-1 h-7 w-7 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <p className="text-[20px] font-bold text-ink">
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
                    className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-soft"
                  >
                    <div className="flex items-start gap-3">
                      <MicOff
                        className="mt-1 h-7 w-7 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <div className="space-y-1 text-[20px]">
                        <p className="font-bold text-primary">
                          Microphone access is turned off
                        </p>
                        <p className="font-medium text-ink">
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
                    className="rounded-control border border-primary/25 bg-surface px-4 py-3 text-[20px] font-medium text-primary"
                  >
                    {missingVoiceNote}
                  </div>
                )}
              </div>

              {/* Right: pilot status, the conversation thread and (with ?debug=1) diagnostics */}
              <div className="w-full space-y-4 lg:col-span-7">
                {pilotSession && (
                  <PilotStatusBar
                    participantCode={pilotSession.participantCode}
                    onStop={stopPilotSession}
                  />
                )}

                <TranscriptPanel
                  entries={entries}
                  proofMode={Boolean(prefs.proofMode)}
                  onExampleClick={(phrase) => void processUtterance(phrase, 1.0)}
                />

                {debugEnabled && <SpeechDebugPanel info={debugInfo} />}
              </div>
            </div>
          </main>
        ) : (
          <main className="bb-midnight-home pb-bottom-nav mx-auto min-h-[calc(100dvh-8rem)] w-full max-w-none px-4 pt-5 sm:px-6 sm:pt-8">
            <h1 className="sr-only">BharatByte</h1>

            {/* Keep the first home card fully below the header at every scroll position. */}
            <div className="bb-home-content mx-auto w-full max-w-[700px] space-y-6">
              {pilotSession && (
                <PilotStatusBar
                  participantCode={pilotSession.participantCode}
                  onStop={stopPilotSession}
                />
              )}

              <SectionErrorBoundary
                lang={engineState.lang}
                sectionLabel="Elder home"
                onReset={handleRestart}
              >
                <ElderHome
                  lang={activeLang}
                  mode={engineState.mode}
                  stepIndex={engineState.stepIndex}
                  totalSteps={activeGuide ? activeGuide.steps.length : 0}
                  instructionText={sheetInstructionText}
                  englishSubtitle={sheetEnglishText}
                  targetWord={currentStep?.target_words?.[0] ?? null}
                  startPhrase={completionStartPhrase}
                  isListening={isListening}
                  isProcessing={isProcessingUtterance}
                  listeningMode={listeningMode}
                  listenNotice={listenNotice}
                  interimCaption={interimCaption}
                  lastHeardText={lastHeardText}
                  audioLevel={audioLevel}
                  pendingConfirm={pendingConfirm}
                  showTextFallback={showTextFallback}
                  missingVoiceNote={missingVoiceNote}
                  usingBrowserVoice={usingBrowserVoice}
                  voiceGuidanceEnabled={Boolean(prefs.voiceGuidance)}
                  voiceGuidanceActive={voiceGuidanceActive}
                  voiceWindowActive={voiceWindowActive}
                  welcomeBackVisible={welcomeBackVisible}
                  proofMode={Boolean(prefs.proofMode)}
                  lastTurnProof={lastTurnProof}
                  familyGuides={getAllGuides().filter((guide) => guide.source === "family")}
                  speechSupported={speechSupported}
                  micDenied={micDenied}
                  showGuideChips={idleChoicesVisible && engineState.mode === "idle"}
                  showLanguageButtons={languageChoicesVisible}
                  onSelectLanguage={applyLanguage}
                  teachRequestText={paired ? teachRequestText : null}
                  homeAiQuestion={homeAiQuestion}
                  homeAiLang={homeAiLang}
                  showBrowserLanguageChoices={showBrowserLanguageChoices}
                  onSelectBrowserLanguage={(lang) => setNextBrowserRecognitionLang(lang)}
                  llmAvailable={llmConnected}
                  safetyReason={safetyReason}
                  scamFlagged={scamFlagged}
                  paired={paired}
                  disconnectedNotice={disconnectedNotice}
                  familyBadge={familyBadge}
                  contacts={paired ? familyContacts : []}
                  pendingCallTarget={pendingCallTarget}
                  onDismissCallConfirm={() => setPendingCallTarget(null)}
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
                onStartVoiceGuidance={handleStartVoiceGuidance}
                onStopListening={handleStopListening}
                onTypeInstead={() => {
                  interruptSpeechAndListening();
                  setShowTextFallback(true);
                }}
                onWelcomeBackTap={handleWelcomeBackTap}
                onDone={() => {
                  audioUnlockedRef.current = true;
                  void processUtterance("done", 1.0);
                }}
                onBack={() => {
                  audioUnlockedRef.current = true;
                  void processUtterance("back", 1.0);
                }}
                onRepeat={() => {
                  audioUnlockedRef.current = true;
                  void processUtterance("repeat", 1.0);
                }}
                onSimplify={() => {
                  audioUnlockedRef.current = true;
                  void processUtterance("simpler", 1.0);
                }}
                onTellWhatYouSee={() => void processUtterance("stuck", 1.0)}
                onHelp={() => void processUtterance("help me", 1.0)}
                onSubmitText={(text) =>
                  void processUtterance(text, 1.0, null, true)
                }
                onConfirmPending={() => void handleConfirmPending()}
                onRetryListen={handleRetryListen}
                onEditSubmit={(edited) => void handleEditHeardSubmit(edited)}
                onSelectGuide={handleSelectGuideChip}
                onTellFamily={() => void processUtterance("help me", 1.0)}
                onWhatCanYouHelpWith={handleWhatCanYouHelpWith}
                onContinueFromCard={returnToCurrentGuideStep}
                onFallbackToHandoff={handleSafetyFallbackToHandoff}
                onOpenSettings={() => setSettingsOpen(true)}
                onRestart={handleRestart}
              />
              </SectionErrorBoundary>

              {debugEnabled && <SpeechDebugPanel info={debugInfo} />}
            </div>

          </main>
        )}

        {/* Same 4-tab elder navigation on both / and /practice */}
        <ElderBottomNav
          lang={engineState.lang}
          onShowMyScreen={() => screenPickerRef.current?.click()}
          onOpenMyFamily={handleOpenMyFamily}
          onOpenSettings={() => setSettingsOpen(true)}
        />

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
            className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-page px-[12px] pb-6 sm:px-4"
          >
            {/* Spacer instead of top padding, so the sticky header sits flush at the top. */}
            <div className="h-6" aria-hidden="true" />
            <SectionErrorBoundary
              lang={engineState.lang}
              sectionLabel="Screen help"
              onReset={() => setScreenHelpBlob(null)}
            >
              <ScreenHelp
              imageBlob={screenHelpBlob}
              activeGuide={activeGuide ?? null}
              stepIndex={engineState.stepIndex}
              lang={engineState.lang}
              showDebugWords={debugEnabled}
              llmAvailable={llmConnected}
              sarvamAvailable={sarvamConnected}
              paired={paired}
              proofMode={Boolean(prefs.proofMode)}
              contacts={paired ? familyContacts : []}
              onSelectGuide={(guideId, startStepIndex = 0) => {
                const selected = getGuideById(guideId);
                if (!selected) return;
                const guideLang =
                  selected.source === "family" && selected.languages?.[0]
                    ? selected.languages[0]
                    : engineState.lang;
                const clamped = Math.max(
                  0,
                  Math.min(startStepIndex, selected.steps.length - 1)
                );
                const startStep = selected.steps[clamped] ?? selected.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  lang: guideLang,
                  mode: "guiding",
                  guideId: selected.guide_id,
                  stepIndex: clamped,
                  failCount: 0,
                  mismatchCount: 0,
                }));
                setUiScreen(startStep.screen);
                setHighlightTarget(startStep.target);
                setDisplayText(startStep.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" && selected.source !== "family"
                    ? startStep.instruction_text.en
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
                  lang: guideLang,
                  mode: "guiding",
                  stepIndex: newIndex,
                  mismatchCount: 0,
                }));
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" && activeGuide.source !== "family"
                    ? step.instruction_text.en
                    : null
                );
              }}
              onNotSure={(syncedIdx) => {
                setEngineState((prev) => ({
                  ...prev,
                  mode: "awaiting_screen",
                  stepIndex: syncedIdx,
                }));
                setDisplayText(MESSAGES.screenDifferent[activeGuideLang]);
                setDisplayEnglishText(
                  activeGuideLang !== "en" && !isFamilyGuide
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
                  lang: guideLang,
                  mode: "guiding",
                  stepIndex: prevIdx,
                  mismatchCount: 0,
                }));
                setSafetyReason(null);
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" && activeGuide.source !== "family"
                    ? step.instruction_text.en
                    : null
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
                applyEngineResult(syncedState, result, "done");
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
                const guideLang =
                  activeGuide.source === "family" && activeGuide.languages?.[0]
                    ? activeGuide.languages[0]
                    : engineState.lang;
                const step =
                  activeGuide.steps[syncedIdx] ?? activeGuide.steps[0];
                setEngineState((prev) => ({
                  ...prev,
                  lang: guideLang,
                  mode: "guiding",
                  stepIndex: syncedIdx,
                  mismatchCount: 0,
                }));
                setSafetyReason(null);
                setUiScreen(step.screen);
                setHighlightTarget(step.target);
                setDisplayText(step.instruction_text[guideLang]);
                setDisplayEnglishText(
                  guideLang !== "en" && activeGuide.source !== "family"
                    ? step.instruction_text.en
                    : null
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
              onClose={() => {
                setScreenHelpBlob(null);
                setScreenshotError(null);
              }}
              />
            </SectionErrorBoundary>
          </div>
        )}

        {isPractice && pendingCallTarget && (
          <div className="fixed inset-x-4 bottom-6 z-40 mx-auto max-w-lg">
            <CallConfirmCard
              lang={engineState.lang}
              contact={pendingCallTarget}
              onCancel={() => setPendingCallTarget(null)}
            />
          </div>
        )}

        <MyFamilySheet
          isOpen={myFamilyOpen}
          lang={engineState.lang}
          paired={paired}
          familyName={connectedFamilyName}
          connectedSince={connectedSince}
          contacts={paired ? familyContacts : []}
          onDisconnected={() => clearPairedConnectionState(false)}
          onTellFamily={() => void processUtterance("help me", 1.0)}
          onClose={() => {
            stopAllAudio();
            setMyFamilyOpen(false);
          }}
        />
      </div>
    </MotionConfig>
  );
}
