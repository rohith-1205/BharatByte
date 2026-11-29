/**
 * BharatByte Main Page.
 * Coordinates Onboarding, Settings, KeyBanner, PhoneFrame, HelperBubble, BottomSheet,
 * SafetyCard, FamilyHandoff, SuccessCard, TranscriptPanel, failure fallbacks,
 * 20-second silence encouragement, lib/engine, and lib/speech.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Globe, Info, Mic, MicOff, Settings as SettingsIcon } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { BottomSheet } from "@/components/BottomSheet";
import { FamilyHandoff } from "@/components/FamilyHandoff";
import { HelperBubble } from "@/components/HelperBubble";
import { KeyBanner } from "@/components/KeyBanner";
import { Onboarding } from "@/components/Onboarding";
import { PhoneFrame } from "@/components/PhoneFrame";
import { SafetyCard } from "@/components/SafetyCard";
import { Settings } from "@/components/Settings";
import { SuccessCard } from "@/components/SuccessCard";
import { TextFallbackBar } from "@/components/TextFallbackBar";
import {
  TranscriptPanel,
  type TranscriptEntry,
} from "@/components/TranscriptPanel";
import {
  createInitialState,
  handleUtterance,
  type EngineState,
} from "@/lib/engine";
import { swiggyChangeAddressGuide } from "@/lib/guides";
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
import { SCREEN_NAMES } from "@/lib/messages";

const IDLE_PROMPT: LocalText = {
  en: "Tap the mic and say 'Change address' to begin.",
  ta: "தொடங்க மைக்கைத் தட்டி 'முகவரி மாற்ற' என்று சொல்லுங்கள்.",
  hi: "शुरू करने के लिए माइक दबाएँ और 'पता बदलना है' बोलें।",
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

const DEMO_PHRASES = [
  { label: "Change address", text: "Change address" },
  { label: "Done", text: "done" },
  { label: "I'm stuck", text: "I'm stuck" },
  { label: "OTP scam test", text: "Someone is asking for my OTP" },
];

const SILENCE_TIMEOUT_MS = 20_000;

export default function HomePage() {
  const [prefs, setPrefs] = useState<UserPrefs>(DEFAULT_PREFS);
  const [hydrated, setHydrated] = useState(false);
  const [sarvamConnected, setSarvamConnected] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [engineState, setEngineState] = useState<EngineState>(() =>
    createInitialState("en")
  );
  const [safetyReason, setSafetyReason] = useState<SafetyReason | null>(null);
  const [uiScreen, setUiScreen] = useState<ScreenName>("swiggy_home");
  const [highlightTarget, setHighlightTarget] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const [speechSupported, setSpeechSupported] = useState(true);
  const [micDenied, setMicDenied] = useState(false);
  const [missingVoiceLang, setMissingVoiceLang] = useState<Lang | null>(null);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [displayText, setDisplayText] = useState<string>(IDLE_PROMPT.en);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [activityTick, setActivityTick] = useState(0);

  const entryCounter = useRef(0);

  // Restore saved preferences, check recognition support, and inspect /api/status.
  useEffect(() => {
    const saved = loadPrefs();
    setPrefs(saved);
    setEngineState((prev) => ({ ...prev, lang: saved.lang }));
    setDisplayText(IDLE_PROMPT[saved.lang]);
    setHydrated(true);

    const supported = isRecognitionSupported();
    setSpeechSupported(supported);
    if (!supported) {
      setShowTextFallback(true);
    }

    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sarvam?: boolean } | null) => {
        setSarvamConnected(Boolean(data?.sarvam));
      })
      .catch(() => {
        setSarvamConnected(false);
      });

    return () => {
      stopAllSpeech();
    };
  }, []);

  const nextEntryId = useCallback((): string => {
    entryCounter.current += 1;
    return `entry-${entryCounter.current}`;
  }, []);

  const speakWithVoiceCheck = useCallback(
    async (text: string, lang: Lang) => {
      setMissingVoiceLang(null);
      await speak(text, lang, {
        onMissingVoice: () => {
          setMissingVoiceLang(lang);
        },
      });
    },
    []
  );

  // Gently encourage the user if silent for 20 seconds while guiding.
  useEffect(() => {
    if (engineState.mode !== "guiding" || isListening) {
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
    activityTick,
    nextEntryId,
    speakWithVoiceCheck,
  ]);

  function applyLanguage(lang: Lang) {
    stopAllSpeech();
    setIsListening(false);
    setMissingVoiceLang(null);
    setActivityTick((n) => n + 1);
    setEngineState((prev) => ({ ...prev, lang }));

    const nextPrefs = { ...prefs, lang };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);

    if (engineState.mode === "idle") {
      setDisplayText(IDLE_PROMPT[lang]);
    } else if (engineState.mode === "guiding") {
      const step = swiggyChangeAddressGuide.steps[engineState.stepIndex];
      if (step) setDisplayText(step.instruction_text[lang]);
    }
  }

  async function processUtterance(rawText: string, confidence: number) {
    setActivityTick((n) => n + 1);
    const safeUserText = redact(rawText).trim();
    const result = handleUtterance(engineState, rawText, confidence);

    setEngineState(result.state);
    setSafetyReason(result.safetyReason ?? null);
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
          text: safeUserText,
          lang: result.state.lang,
        });
      }
      next.push({
        id: nextEntryId(),
        speaker: "assistant",
        text: result.reply.text,
        lang: result.reply.lang,
      });
      return next;
    });

    await speakWithVoiceCheck(result.reply.text, result.reply.lang);
  }

  async function handleMicTap() {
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
    const { text, confidence } = await listenOnce(engineState.lang, {
      onPermissionDenied: () => {
        denied = true;
        setMicDenied(true);
        setShowTextFallback(true);
      },
    });
    setIsListening(false);

    if (denied) {
      return;
    }

    await processUtterance(text, confidence);
  }

  function handlePause() {
    stopAllSpeech();
    setIsListening(false);
    setActivityTick((n) => n + 1);
  }

  function returnToCurrentGuideStep() {
    const step =
      swiggyChangeAddressGuide.steps[engineState.stepIndex] ??
      swiggyChangeAddressGuide.steps[0];
    setEngineState((prev) => ({
      ...prev,
      mode: "guiding",
      mismatchCount: 0,
    }));
    setSafetyReason(null);
    setUiScreen(step.screen);
    setHighlightTarget(step.target);
    setDisplayText(step.instruction_text[engineState.lang]);
    setActivityTick((n) => n + 1);
  }

  function handleRestart() {
    stopAllSpeech();
    setEngineState(createInitialState(prefs.lang));
    setSafetyReason(null);
    setUiScreen("swiggy_home");
    setHighlightTarget(null);
    setDisplayText(IDLE_PROMPT[prefs.lang]);
    setActivityTick((n) => n + 1);
  }

  const currentStep =
    swiggyChangeAddressGuide.steps[engineState.stepIndex] ??
    swiggyChangeAddressGuide.steps[0];

  const missingVoiceNote = missingVoiceLang
    ? `Showing text because this device has no ${LANGUAGE_NAME[missingVoiceLang]} voice`
    : null;

  return (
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
            applyLanguage(updated.lang);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <header className="border-b-2 border-indigo/15 bg-white/90 px-4 py-4 shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-tight text-indigo">
              BharatByte
            </h1>
            <p className="text-[18px] font-semibold text-[#0A6E62]">
              Fewer &apos;How do I do this?&apos; calls. More &apos;How are
              you?&apos; calls.
            </p>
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
                  className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold transition ${
                    active
                      ? "border-indigo bg-indigo text-white shadow"
                      : "border-indigo/30 bg-cream text-[#1A1F36] hover:border-indigo"
                  }`}
                >
                  <Globe className="h-5 w-5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo/30 bg-white px-4 py-2 text-[18px] font-bold text-indigo hover:border-indigo"
            >
              <SettingsIcon className="h-5 w-5" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        <KeyBanner
          visible={!sarvamConnected && !bannerDismissed}
          onDismiss={() => setBannerDismissed(true)}
        />
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-4 py-8 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-5">
          <PhoneFrame
            screen={uiScreen}
            highlightTarget={highlightTarget}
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
                    onOpen={() => setSheetOpen(true)}
                  />
                )}

                <BottomSheet
                  isOpen={sheetOpen}
                  mode={engineState.mode}
                  lang={engineState.lang}
                  stepIndex={engineState.stepIndex}
                  totalSteps={swiggyChangeAddressGuide.steps.length}
                  instructionText={displayText}
                  isListening={isListening}
                  showTextFallback={showTextFallback}
                  missingVoiceNote={missingVoiceNote}
                  onCollapse={() => setSheetOpen(false)}
                  onMicTap={() => void handleMicTap()}
                  onDone={() => void processUtterance("done", 1.0)}
                  onRepeat={() => void processUtterance("repeat", 1.0)}
                  onPause={handlePause}
                  onHelp={() => void processUtterance("help me", 1.0)}
                  onSubmitText={(text) => void processUtterance(text, 1.0)}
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
        </div>

        <div className="space-y-4 lg:col-span-7">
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
                  onSubmitText={(text) => void processUtterance(text, 1.0)}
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
                  onSubmitText={(text) => void processUtterance(text, 1.0)}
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

          {prefs.demoMode && (
            <section
              aria-label="Demo mode quick phrases"
              className="rounded-3xl border-2 border-saffron bg-white p-4 shadow"
            >
              <p className="mb-3 text-[18px] font-extrabold text-indigo">
                Demo Mode: Tap a phrase to simulate voice
              </p>
              <div className="flex flex-wrap gap-2">
                {DEMO_PHRASES.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void processUtterance(item.text, 1.0)}
                    className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
                  >
                    <Mic className="h-5 w-5 text-indigo" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          <TranscriptPanel entries={entries} />
        </div>
      </main>
    </div>
  );
}
