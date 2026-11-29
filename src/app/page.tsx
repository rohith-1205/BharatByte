/**
 * Main BharatByte Workspace Page.
 * Coordinates the voice guide, fixed Swiggy address steps, deterministic safety checks,
 * screen recovery, preferences storage, and WhatsApp family draft modal.
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LanguageBar } from "@/components/LanguageBar";
import { ScamAlertBanner } from "@/components/ScamAlertBanner";
import { SimulatedSwiggyPhone } from "@/components/SimulatedSwiggyPhone";
import { VoiceAssistantPanel } from "@/components/VoiceAssistantPanel";
import { WhatsAppDraftModal } from "@/components/WhatsAppDraftModal";
import {
  SWIGGY_ADDRESS_GUIDE,
  getGuideStepByIndex,
  getRecoveryForScreen,
} from "@/lib/guide";
import { matchVoiceInput } from "@/lib/matcher";
import { redactSensitiveNumbers } from "@/lib/redact";
import { evaluateSafetyRules } from "@/lib/safety";
import type { ProviderStatus } from "@/lib/serverConfig";
import {
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
  type BrowserSpeechRecognition,
} from "@/lib/speech";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from "@/lib/storage";
import type {
  LanguageCode,
  SafetyAlert,
  SimulatedScreenId,
  UserPreferences,
} from "@/lib/types";
import type { WhatsAppDraftReason } from "@/lib/whatsapp";

export default function BharatBytePage() {
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(
    null
  );

  const [stepIndex, setStepIndex] = useState(0);
  const [screenId, setScreenId] = useState<SimulatedScreenId>("home");
  const [activeAddressLabel, setActiveAddressLabel] = useState("Home");
  const [activeAddressDetail, setActiveAddressDetail] = useState(
    "14, Anna Salai, Chennai"
  );

  const [safetyAlert, setSafetyAlert] = useState<SafetyAlert>({ isSafe: true });
  const [showRecoveryPicker, setShowRecoveryPicker] = useState(false);

  const [whatsAppOpen, setWhatsAppOpen] = useState(false);
  const [whatsAppReason, setWhatsAppReason] =
    useState<WhatsAppDraftReason>("address_updated");

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [lastTranscript, setLastTranscript] = useState("");
  const [helperNotice, setHelperNotice] = useState("");

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const currentStep = getGuideStepByIndex(stepIndex);
  const activeRecovery = getRecoveryForScreen(screenId);
  const activeTargetElementId = activeRecovery
    ? activeRecovery.targetElementId
    : currentStep.targetElementId;

  // Load saved UI preferences & check optional server API key status.
  useEffect(() => {
    setPrefs(loadPreferences());
    setSpeechSupported(isSpeechRecognitionSupported());

    fetch("/api/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ProviderStatus | null) => {
        if (data) setProviderStatus(data);
      })
      .catch(() => {
        setProviderStatus({
          openai: "key not set",
          gemini: "key not set",
          mode: "offline-rule-based",
        });
      });

    return () => {
      stopSpeaking();
      recognitionRef.current?.abort();
    };
  }, []);

  const speakMessage = useCallback(
    (text: string, overrideLang?: LanguageCode) => {
      const lang = overrideLang ?? prefs.language;
      if (!prefs.voiceEnabled) return;
      speakText(
        text,
        lang,
        prefs.speechRate,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false)
      );
    },
    [prefs.language, prefs.speechRate, prefs.voiceEnabled]
  );

  function handleSelectLanguage(lang: LanguageCode) {
    const nextPrefs = { ...prefs, language: lang };
    setPrefs(nextPrefs);
    savePreferences(nextPrefs);
    const stepText = activeRecovery
      ? activeRecovery.spokenText[lang]
      : currentStep.spokenText[lang];
    if (nextPrefs.voiceEnabled) {
      speakText(
        stepText,
        lang,
        nextPrefs.speechRate,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false)
      );
    }
  }

  function handleToggleVoice() {
    const nextEnabled = !prefs.voiceEnabled;
    const nextPrefs = { ...prefs, voiceEnabled: nextEnabled };
    setPrefs(nextPrefs);
    savePreferences(nextPrefs);
    if (!nextEnabled) {
      stopSpeaking();
      setIsSpeaking(false);
    }
  }

  function goToStep(nextIdx: number) {
    const bounded = Math.max(
      0,
      Math.min(nextIdx, SWIGGY_ADDRESS_GUIDE.steps.length - 1)
    );
    const nextStep = getGuideStepByIndex(bounded);
    setStepIndex(bounded);
    setScreenId(nextStep.screenId);
    setShowRecoveryPicker(false);
    setSafetyAlert({ isSafe: true });
    speakMessage(nextStep.spokenText[prefs.language]);
  }

  function triggerUnexpectedScreen(unexpected: SimulatedScreenId) {
    setScreenId(unexpected);
    setShowRecoveryPicker(false);

    const safety = evaluateSafetyRules("", unexpected);
    setSafetyAlert(safety);

    const recovery = getRecoveryForScreen(unexpected);
    if (!safety.isSafe && safety.warning) {
      speakMessage(safety.warning[prefs.language]);
    } else if (recovery) {
      speakMessage(recovery.spokenText[prefs.language]);
    }
  }

  function recoverBackToGuide(fromScreen: SimulatedScreenId) {
    setSafetyAlert({ isSafe: true });
    if (fromScreen === "gps_permission") {
      goToStep(2); // Map pin / manual street entry
      return;
    }
    // Return to the current guide step's screen
    const step = getGuideStepByIndex(stepIndex);
    setScreenId(step.screenId);
    speakMessage(step.spokenText[prefs.language]);
  }

  async function handleUtterance(rawText: string) {
    const { sanitized, hadRedaction } = redactSensitiveNumbers(rawText);
    setLastTranscript(sanitized);

    if (hadRedaction) {
      setHelperNotice(
        "Safety note: 4–8 digit numbers (like OTPs or PINs) were hidden automatically."
      );
    } else {
      setHelperNotice("");
    }

    // 1. Always evaluate deterministic safety rules in code first.
    const safety = evaluateSafetyRules(sanitized, screenId);
    if (!safety.isSafe) {
      setSafetyAlert(safety);
      if (safety.warning) speakMessage(safety.warning[prefs.language]);
      return;
    }

    // 2. Run local rule-based matcher first (works 100% offline/keyless).
    let match = matchVoiceInput(sanitized);

    // 3. If unknown and server has an optional key, ask /api/assist with redacted text.
    if (match.intent === "unknown" && providerStatus?.mode === "enhanced") {
      try {
        const res = await fetch("/api/assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: sanitized,
            language: prefs.language,
            screenId,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { match?: typeof match };
          if (data.match) match = data.match;
        }
      } catch {
        // Keep deterministic offline fallback cleanly.
      }
    }

    switch (match.intent) {
      case "start_flow":
        goToStep(0);
        break;
      case "next_step":
        if (activeRecovery) {
          recoverBackToGuide(screenId);
        } else {
          goToStep(stepIndex + 1);
        }
        break;
      case "prev_step":
        goToStep(stepIndex - 1);
        break;
      case "repeat_step":
        speakMessage(
          activeRecovery
            ? activeRecovery.spokenText[prefs.language]
            : currentStep.spokenText[prefs.language]
        );
        break;
      case "screen_different":
        setShowRecoveryPicker(true);
        setHelperNotice(
          "No problem! Choose what you see on your screen below."
        );
        speakMessage(
          prefs.language === "ta"
            ? "கவலைப்படாதீர்கள். உங்கள் திரையில் என்ன தெரிகிறது என்று கீழே தேர்ந்தெடுக்கவும்."
            : prefs.language === "hi"
              ? "चिंता न करें। नीचे चुनें कि आपकी स्क्रीन पर क्या दिख रहा है।"
              : "No problem! Choose what you see on your screen using the options below."
        );
        break;
      case "recover_popup":
        triggerUnexpectedScreen("promo_popup");
        break;
      case "recover_cart":
        triggerUnexpectedScreen("cart_screen");
        break;
      case "recover_gps":
        triggerUnexpectedScreen("gps_permission");
        break;
      case "scam_help":
        triggerUnexpectedScreen("scam_popup");
        break;
      case "draft_whatsapp":
        setWhatsAppReason(
          safetyAlert.isSafe ? "address_updated" : "scam_alert"
        );
        setWhatsAppOpen(true);
        break;
      case "set_address":
        if (match.extractedAddress) {
          setActiveAddressLabel("New Address");
          setActiveAddressDetail(match.extractedAddress);
          goToStep(3);
        }
        break;
      default:
        setHelperNotice(
          "Try saying 'Next step', 'Repeat', 'Screen looks different', or 'WhatsApp family'."
        );
        speakMessage(currentStep.spokenText[prefs.language]);
        break;
    }
  }

  function handleToggleListening() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = createSpeechRecognition(prefs.language);
    if (!recognition) {
      setSpeechSupported(false);
      return;
    }

    stopSpeaking();
    recognitionRef.current = recognition;
    setIsListening(true);
    setHelperNotice("Listening... Speak in Tamil, Hindi, or English.");

    recognition.onresult = (event) => {
      const lastIdx = event.results.length - 1;
      const result = event.results[lastIdx];
      const transcript = result[0]?.transcript ?? "";
      if (result.isFinal && transcript.trim()) {
        setIsListening(false);
        void handleUtterance(transcript);
      } else if (transcript.trim()) {
        const { sanitized } = redactSensitiveNumbers(transcript);
        setLastTranscript(sanitized);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
      setHelperNotice(
        "Could not hear clearly. You can tap Speak again or type below."
      );
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFF8EE]">
      <LanguageBar
        language={prefs.language}
        voiceEnabled={prefs.voiceEnabled}
        providerStatus={providerStatus}
        onSelectLanguage={handleSelectLanguage}
        onToggleVoice={handleToggleVoice}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <ScamAlertBanner
          alert={safetyAlert}
          language={prefs.language}
          onDismissSafety={() => recoverBackToGuide("scam_popup")}
          onDraftFamilyAlert={() => {
            setWhatsAppReason("scam_alert");
            setWhatsAppOpen(true);
          }}
        />

        <WhatsAppDraftModal
          isOpen={whatsAppOpen}
          language={prefs.language}
          reason={whatsAppReason}
          addressLabel={`${activeAddressLabel} (${activeAddressDetail})`}
          onChangeReason={setWhatsAppReason}
          onClose={() => setWhatsAppOpen(false)}
        />

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <VoiceAssistantPanel
              language={prefs.language}
              currentStep={currentStep}
              totalSteps={SWIGGY_ADDRESS_GUIDE.steps.length}
              activeRecovery={activeRecovery}
              isListening={isListening}
              isSpeaking={isSpeaking}
              speechSupported={speechSupported}
              lastTranscript={lastTranscript}
              helperNotice={helperNotice}
              showRecoveryPicker={showRecoveryPicker}
              onToggleListening={handleToggleListening}
              onSpeakAgain={() =>
                speakMessage(
                  activeRecovery
                    ? activeRecovery.spokenText[prefs.language]
                    : currentStep.spokenText[prefs.language]
                )
              }
              onPrevStep={() => goToStep(stepIndex - 1)}
              onNextStep={() =>
                activeRecovery
                  ? recoverBackToGuide(screenId)
                  : goToStep(stepIndex + 1)
              }
              onToggleRecoveryPicker={() =>
                setShowRecoveryPicker((prev) => !prev)
              }
              onPickUnexpectedScreen={triggerUnexpectedScreen}
              onSubmitUtterance={(text) => void handleUtterance(text)}
              onOpenWhatsApp={() => {
                setWhatsAppReason(
                  safetyAlert.isSafe ? "address_updated" : "scam_alert"
                );
                setWhatsAppOpen(true);
              }}
            />
          </div>

          <div className="lg:col-span-5">
            <SimulatedSwiggyPhone
              screenId={screenId}
              targetElementId={activeTargetElementId}
              activeAddressLabel={activeAddressLabel}
              activeAddressDetail={activeAddressDetail}
              onTapTopAddressBar={() => goToStep(1)}
              onSelectSavedAddress={(label, detail) => {
                setActiveAddressLabel(label);
                setActiveAddressDetail(detail);
                goToStep(4);
              }}
              onTapAddNewAddress={() => goToStep(2)}
              onConfirmMapPin={(street) => {
                setActiveAddressDetail(street);
                goToStep(3);
              }}
              onSaveFinalAddress={(fullAddress, label) => {
                setActiveAddressLabel(label);
                setActiveAddressDetail(fullAddress);
                goToStep(4);
              }}
              onTriggerUnexpectedScreen={triggerUnexpectedScreen}
              onRecoverFromUnexpected={recoverBackToGuide}
              onResetFlow={() => {
                setActiveAddressLabel("Home");
                setActiveAddressDetail("14, Anna Salai, Chennai");
                goToStep(0);
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
