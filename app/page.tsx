/**
 * BharatByte Main Page.
 * Wires PhoneFrame, HelperBubble, BottomSheet, TranscriptPanel, lib/engine, and lib/speech
 * so elders can navigate the simulated Swiggy address change flow primarily by voice.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";
import { HelperBubble } from "@/components/HelperBubble";
import { PhoneFrame } from "@/components/PhoneFrame";
import {
  TranscriptPanel,
  type TranscriptEntry,
} from "@/components/TranscriptPanel";
import { createInitialState, handleUtterance, type EngineState } from "@/lib/engine";
import { swiggyChangeAddressGuide } from "@/lib/guides";
import { redact } from "@/lib/redact";
import {
  isRecognitionSupported,
  listenOnce,
  speak,
  stopAllSpeech,
} from "@/lib/speech";
import type { Lang, LocalText, ScreenName } from "@/lib/types";

const LANG_STORAGE_KEY = "bharatbyte_lang_v1";

const IDLE_PROMPT: LocalText = {
  en: "Tap the mic and say 'Change address' to begin.",
  ta: "தொடங்க மைக்கைத் தட்டி 'முகவரி மாற்ற' என்று சொல்லுங்கள்.",
  hi: "शुरू करने के लिए माइक दबाएँ और 'पता बदलना है' बोलें।",
};

const LANGUAGE_OPTIONS: Array<{ code: Lang; label: string }> = [
  { code: "en", label: "English" },
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिन्दी" },
];

export default function HomePage() {
  const [engineState, setEngineState] = useState<EngineState>(() =>
    createInitialState("en")
  );
  const [uiScreen, setUiScreen] = useState<ScreenName>("swiggy_home");
  const [highlightTarget, setHighlightTarget] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [displayText, setDisplayText] = useState<string>(IDLE_PROMPT.en);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);

  const entryCounter = useRef(0);

  // Restore saved language preference safely and detect recognition support.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === "ta" || saved === "hi" || saved === "en") {
        setEngineState((prev) => ({ ...prev, lang: saved }));
        setDisplayText(IDLE_PROMPT[saved]);
      }
    } catch {
      // Ignore storage errors cleanly.
    }

    if (!isRecognitionSupported()) {
      setShowTextFallback(true);
    }

    return () => {
      stopAllSpeech();
    };
  }, []);

  function nextEntryId(): string {
    entryCounter.current += 1;
    return `entry-${entryCounter.current}`;
  }

  function handleLanguageChange(lang: Lang) {
    stopAllSpeech();
    setIsListening(false);
    setEngineState((prev) => ({ ...prev, lang }));

    if (engineState.mode === "idle") {
      setDisplayText(IDLE_PROMPT[lang]);
    } else if (engineState.mode === "guiding") {
      const step = swiggyChangeAddressGuide.steps[engineState.stepIndex];
      if (step) setDisplayText(step.instruction_text[lang]);
    }

    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors cleanly.
    }
  }

  async function processUtterance(rawText: string, confidence: number) {
    const safeUserText = redact(rawText).trim();
    const result = handleUtterance(engineState, rawText, confidence);

    setEngineState(result.state);
    setHighlightTarget(result.highlightTarget);
    if (result.screen) {
      setUiScreen(result.screen as ScreenName);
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

    await speak(result.reply.text, result.reply.lang);
  }

  async function handleMicTap() {
    if (isListening) {
      stopAllSpeech();
      setIsListening(false);
      return;
    }

    stopAllSpeech();
    setIsListening(true);
    const { text, confidence } = await listenOnce(engineState.lang);
    setIsListening(false);

    await processUtterance(text, confidence);
  }

  function handlePause() {
    stopAllSpeech();
    setIsListening(false);
  }

  return (
    <div className="min-h-screen bg-cream text-[#1A1F36]">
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
                  onClick={() => handleLanguageChange(opt.code)}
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
          </div>
        </div>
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
                  stepIndex={engineState.stepIndex}
                  totalSteps={swiggyChangeAddressGuide.steps.length}
                  instructionText={displayText}
                  isListening={isListening}
                  showTextFallback={showTextFallback}
                  onCollapse={() => setSheetOpen(false)}
                  onMicTap={() => void handleMicTap()}
                  onRepeat={() => void processUtterance("repeat", 1.0)}
                  onPause={handlePause}
                  onHelp={() => void processUtterance("help me", 1.0)}
                  onSubmitText={(text) => void processUtterance(text, 1.0)}
                />
              </>
            )}
          />
        </div>

        <div className="lg:col-span-7">
          <TranscriptPanel entries={entries} />
        </div>
      </main>
    </div>
  );
}
