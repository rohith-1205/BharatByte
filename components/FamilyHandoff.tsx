/**
 * Family handoff card rendered over the bottom sheet.
 * Previews a localized "I'm stuck at the <step name> step on Swiggy. Please call me."
 * WhatsApp message with "Send on WhatsApp" and "Cancel" buttons, or kindly explains
 * how to add a trusted contact and consent in Settings if missing.
 */
"use client";

import { ExternalLink, MessageCircle, Settings as SettingsIcon, X } from "lucide-react";
import { motion } from "framer-motion";
import { normalizeWhatsAppPhone } from "@/lib/prefs";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

export type HandoffSituation = "stuck" | "scam";

const DEMO_CONTACT_NAME = "Priya (demo)";

const SCAM_MESSAGE: Record<Lang, string> = {
  en: "Someone called asking for my OTP or PIN. Please call me now.",
  ta: "யாரோ போன் செய்து என் OTP அல்லது PIN கேட்கிறார்கள். உடனே என்னை அழைக்கவும்.",
  hi: "किसी ने कॉल करके मेरा OTP या PIN माँगा है। कृपया मुझे अभी कॉल करें।",
};

interface FamilyHandoffProps {
  lang: Lang;
  appName?: string;
  stepName: string;
  situation?: HandoffSituation;
  demoMode?: boolean;
  contactName: string;
  contactPhone: string;
  contactConsent: boolean;
  onCancel: () => void;
  onOpenSettings: () => void;
}

/**
 * Formats the localized WhatsApp help message for either a stuck step or a scam call.
 */
export function buildHandoffMessage(
  lang: Lang,
  appName: string,
  stepName: string,
  situation: HandoffSituation = "stuck"
): string {
  if (situation === "scam") {
    return SCAM_MESSAGE[lang];
  }
  const safeStep = redact(stepName);
  const safeApp = redact(appName);
  if (lang === "ta") {
    return `${safeApp} இல் '${safeStep}' படியில் மாட்டிக்கொண்டேன். தயவுசெய்து எனக்கு அழைக்கவும்.`;
  }
  if (lang === "hi") {
    return `मैं ${safeApp} पर '${safeStep}' वाले कदम पर अटक गया हूँ। कृपया मुझे कॉल करें।`;
  }
  return `I'm stuck at the ${safeStep} step on ${safeApp}. Please call me.`;
}

export function FamilyHandoff({
  lang,
  appName = "Swiggy",
  stepName,
  situation = "stuck",
  demoMode = false,
  contactName,
  contactPhone,
  contactConsent,
  onCancel,
  onOpenSettings,
}: FamilyHandoffProps) {
  const cleanPhone = normalizeWhatsAppPhone(contactPhone);
  const canSend = contactConsent && cleanPhone.length >= 8;
  const showDemoPreview = !canSend && demoMode;
  const previewName = showDemoPreview ? DEMO_CONTACT_NAME : contactName;
  const previewMessage = buildHandoffMessage(lang, appName, stepName, situation);
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    previewMessage
  )}`;

  return (
    <motion.section
      aria-label="Family handoff"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 26, stiffness: 250 }}
      className="absolute inset-x-0 bottom-0 z-40 flex max-h-[85%] flex-col gap-4 overflow-y-auto rounded-t-3xl border-t-4 border-teal bg-white p-5 text-[#1A1F36] shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <MessageCircle className="h-7 w-7 text-[#0A6E62]" aria-hidden="true" />
        <h2 className="text-[24px] font-extrabold text-indigo">
          Ask Family for Help
        </h2>
      </div>

      <div className="rounded-2xl border-2 border-teal/40 bg-cream p-4">
        <p className="text-[18px] font-bold text-indigo">
          Message preview{previewName ? ` for ${previewName}` : ""}:
        </p>
        <p className="mt-1 text-[18px] font-medium leading-relaxed text-[#1A1F36]">
          {previewMessage}
        </p>
      </div>

      {showDemoPreview && (
        <div className="rounded-2xl border-2 border-teal bg-teal/15 p-4 text-[18px] font-medium text-[#1A1F36]">
          <strong>Demo:</strong> nothing is sent. In real use, this opens
          WhatsApp with the message for the family member saved at setup, and
          only with the user&apos;s consent.
        </div>
      )}

      {!canSend && !showDemoPreview && (
        <div className="rounded-2xl border-2 border-saffron bg-saffron/15 p-4 text-[18px] font-medium text-[#1A1F36]">
          No saved family contact or consent yet. Open{" "}
          <strong>Settings</strong> (gear icon at top) to add a WhatsApp number
          and tick the consent box.
        </div>
      )}

      <div className="flex flex-col gap-3">
        {canSend ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow"
          >
            <ExternalLink className="h-6 w-6" aria-hidden="true" />
            <span>Send on WhatsApp</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow"
          >
            <SettingsIcon className="h-6 w-6" aria-hidden="true" />
            <span>Open Settings</span>
          </button>
        )}

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo/30 bg-white px-5 py-3 text-[18px] font-bold text-[#1A1F36]"
        >
          <X className="h-6 w-6" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>
    </motion.section>
  );
}
