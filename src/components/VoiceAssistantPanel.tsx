/**
 * Voice Assistant Guide Panel.
 * Displays short, elder-friendly spoken steps (>= 24px instruction text),
 * Web Speech API microphone control, speechSynthesis replay, multilingual quick phrases,
 * typed fallback, and "Screen Looks Different?" recovery options.
 */
"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type {
  GuideStep,
  LanguageCode,
  RecoveryGuide,
  SimulatedScreenId,
} from "@/lib/types";

interface VoiceAssistantPanelProps {
  language: LanguageCode;
  currentStep: GuideStep;
  totalSteps: number;
  activeRecovery?: RecoveryGuide;
  isListening: boolean;
  isSpeaking: boolean;
  speechSupported: boolean;
  lastTranscript: string;
  helperNotice: string;
  showRecoveryPicker: boolean;
  onToggleListening: () => void;
  onSpeakAgain: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onToggleRecoveryPicker: () => void;
  onPickUnexpectedScreen: (screenId: SimulatedScreenId) => void;
  onSubmitUtterance: (text: string) => void;
  onOpenWhatsApp: () => void;
}

const SAMPLE_PHRASES: Array<{ label: string; utterance: string }> = [
  { label: "Tamil: Address maathanum", utterance: "Address maathanum" },
  { label: "Hindi: Screen alag hai", utterance: "Screen alag hai" },
  { label: "Done / Ho gaya", utterance: "Ho gaya next step" },
  { label: "Test Scam: OTP asked", utterance: "Someone is asking for OTP" },
];

export function VoiceAssistantPanel({
  language,
  currentStep,
  totalSteps,
  activeRecovery,
  isListening,
  isSpeaking,
  speechSupported,
  lastTranscript,
  helperNotice,
  showRecoveryPicker,
  onToggleListening,
  onSpeakAgain,
  onPrevStep,
  onNextStep,
  onToggleRecoveryPicker,
  onPickUnexpectedScreen,
  onSubmitUtterance,
  onOpenWhatsApp,
}: VoiceAssistantPanelProps) {
  const [typedInput, setTypedInput] = useState("");

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!typedInput.trim()) return;
    onSubmitUtterance(typedInput);
    setTypedInput("");
  }

  const displayTitle = activeRecovery
    ? activeRecovery.label[language]
    : currentStep.title[language];

  const displayInstruction = activeRecovery
    ? activeRecovery.instruction[language]
    : currentStep.instruction[language];

  return (
    <section
      aria-label="BharatByte Voice Guide"
      className="flex flex-col gap-5 rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-lg"
    >
      {/* Step badge & speak status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#F28C28] px-4 py-2 text-[18px] font-extrabold text-[#1A1F36]">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
          {activeRecovery
            ? "Screen Recovery Mode"
            : `Step ${currentStep.stepNumber} of ${totalSteps}`}
        </span>

        {isSpeaking && (
          <span className="inline-flex items-center gap-2 rounded-full bg-[#0E9F8E]/20 px-4 py-2 text-[18px] font-bold text-[#062B27]">
            <Volume2 className="h-5 w-5 animate-pulse" aria-hidden="true" />
            <span>Speaking...</span>
          </span>
        )}
      </div>

      {/* Main instruction card (>= 24px instruction text) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeRecovery ? activeRecovery.id : currentStep.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="rounded-3xl border-2 border-[#2B3A8F]/15 bg-[#FFF8EE] p-5"
        >
          <p className="text-[18px] font-bold text-[#2B3A8F]">{displayTitle}</p>
          <h2 className="mt-2 text-[26px] font-extrabold leading-snug text-[#1A1F36]">
            {displayInstruction}
          </h2>
          {!activeRecovery && (
            <p className="mt-3 text-[18px] font-medium text-[#1A1F36]/85">
              Tip: {currentStep.hint[language]}
            </p>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Primary voice action row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onToggleListening}
          className={`inline-flex min-h-[64px] items-center justify-center gap-3 rounded-2xl px-5 py-3 text-[20px] font-extrabold shadow-md transition ${
            isListening
              ? "bg-[#0E9F8E] text-[#062B27] ring-4 ring-[#0E9F8E]/40"
              : "bg-[#2B3A8F] text-white hover:bg-[#233078]"
          }`}
        >
          {isListening ? (
            <MicOff className="h-7 w-7" aria-hidden="true" />
          ) : (
            <Mic className="h-7 w-7" aria-hidden="true" />
          )}
          <span>{isListening ? "Listening... Tap to Stop" : "Tap to Speak"}</span>
        </button>

        <button
          type="button"
          onClick={onSpeakAgain}
          className="inline-flex min-h-[64px] items-center justify-center gap-3 rounded-2xl border-2 border-[#0E9F8E] bg-[#0E9F8E] px-5 py-3 text-[20px] font-extrabold text-[#062B27] shadow-md hover:brightness-95"
        >
          <Volume2 className="h-7 w-7" aria-hidden="true" />
          <span>Speak Step Again</span>
        </button>
      </div>

      {/* Live redacted transcript or status */}
      {(lastTranscript || helperNotice || !speechSupported) && (
        <div className="rounded-2xl border-2 border-[#2B3A8F]/15 bg-[#FFF8EE] p-4 text-[18px]">
          {lastTranscript && (
            <p className="font-semibold text-[#1A1F36]">
              You said: &ldquo;{lastTranscript}&rdquo;
            </p>
          )}
          {helperNotice && (
            <p className="mt-1 font-medium text-[#2B3A8F]">{helperNotice}</p>
          )}
          {!speechSupported && (
            <p className="mt-1 font-medium text-[#1A1F36]/80">
              Browser voice mic is unavailable here — you can type or tap a
              phrase below.
            </p>
          )}
        </div>
      )}

      {/* Navigation & Recovery buttons (>= 56px tall with icon + label) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onPrevStep}
          disabled={currentStep.stepNumber === 1 && !activeRecovery}
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-3 text-[18px] font-bold text-[#1A1F36] disabled:opacity-45"
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          <span>Previous Step</span>
        </button>

        <button
          type="button"
          onClick={onNextStep}
          disabled={
            currentStep.stepNumber === totalSteps && !activeRecovery
          }
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#F28C28] px-4 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow disabled:opacity-45"
        >
          <span>Next Step</span>
          <ArrowRight className="h-6 w-6" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleRecoveryPicker}
          aria-expanded={showRecoveryPicker}
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-[#FFF8EE] px-4 py-3 text-[18px] font-bold text-[#2B3A8F]"
        >
          <HelpCircle className="h-6 w-6" aria-hidden="true" />
          <span>Screen Looks Different?</span>
        </button>

        <button
          type="button"
          onClick={onOpenWhatsApp}
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0E9F8E] bg-white px-4 py-3 text-[18px] font-bold text-[#062B27]"
        >
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
          <span>WhatsApp Family</span>
        </button>
      </div>

      {/* Recovery Chooser when screen looks different */}
      {showRecoveryPicker && (
        <div className="rounded-2xl border-2 border-[#F28C28] bg-[#FFF8EE] p-4">
          <p className="text-[18px] font-extrabold text-[#1A1F36]">
            Tell me what you see on your screen:
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => onPickUnexpectedScreen("promo_popup")}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-2 text-left text-[18px] font-bold text-[#1A1F36]"
            >
              <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>An Ad / Offer Popup</span>
            </button>
            <button
              type="button"
              onClick={() => onPickUnexpectedScreen("cart_screen")}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-2 text-left text-[18px] font-bold text-[#1A1F36]"
            >
              <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Cart / Checkout Page</span>
            </button>
            <button
              type="button"
              onClick={() => onPickUnexpectedScreen("gps_permission")}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-2 text-left text-[18px] font-bold text-[#1A1F36]"
            >
              <RotateCcw className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Location / GPS Prompt</span>
            </button>
            <button
              type="button"
              onClick={() => onPickUnexpectedScreen("scam_popup")}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-white px-4 py-2 text-left text-[18px] font-bold text-[#1A1F36]"
            >
              <HelpCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>Asking for OTP / Money</span>
            </button>
          </div>
        </div>
      )}

      {/* Typed / Tap-to-Test multilingual fallback */}
      <form onSubmit={handleFormSubmit} className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="voice-text-input" className="sr-only">
          Type what you want to say in Tamil, Hindi, or English
        </label>
        <input
          id="voice-text-input"
          type="text"
          value={typedInput}
          onChange={(e) => setTypedInput(e.target.value)}
          placeholder="Or type here (Tamil / Hindi / English)..."
          className="min-h-[56px] flex-1 rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-[18px] font-medium text-[#1A1F36] placeholder:text-[#1A1F36]/60"
        />
        <button
          type="submit"
          className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-bold text-white"
        >
          <Send className="h-5 w-5" aria-hidden="true" />
          <span>Send</span>
        </button>
      </form>

      {/* One-tap multilingual voice samples */}
      <div>
        <p className="mb-2 text-[18px] font-bold text-[#1A1F36]/80">
          Try a sample voice phrase:
        </p>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_PHRASES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => onSubmitUtterance(sample.utterance)}
              className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-[#FFF8EE] px-4 py-2 text-[18px] font-semibold text-[#1A1F36] hover:border-[#2B3A8F]"
            >
              <Mic className="h-5 w-5 text-[#2B3A8F]" aria-hidden="true" />
              <span>{sample.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
