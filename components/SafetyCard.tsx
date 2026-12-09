/**
 * Full-width rose (#D7263D) safety warning card rendered over the bottom sheet.
 * Displays a calm shield icon, large safety warning, reason line, 1930 call link,
 * a "Tell my family" button (sending a scam alert if paired, or falling back to
 * FamilyHandoff WhatsApp), and an "I understand, continue" button.
 * If the family cannot be reached at all (offline / timeout), it shows
 * "Couldn't reach your family." with "Try again" and "Send on WhatsApp" in place.
 */
"use client";

import { useState } from "react";
import { Check, CheckCircle2, Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { AlertSendFailed } from "@/components/AlertSendFailed";
import { buildHandoffMessage } from "@/components/FamilyHandoff";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { sendAlert } from "@/lib/elderClient";
import { MESSAGES } from "@/lib/messages";
import type { SafetyReason } from "@/lib/safety";
import type { Lang, LocalText } from "@/lib/types";

interface SafetyCardProps {
  lang: Lang;
  reason: SafetyReason | null;
  paired?: boolean;
  guideId?: string | null;
  stepId?: string | null;
  inline?: boolean;
  onContinue: () => void;
  onFallbackToHandoff?: () => void;
}

const REASON_LINES: Record<SafetyReason, LocalText> = {
  otp_pin: {
    en: "No genuine app ever needs your OTP or PIN.",
    ta: "உண்மையான எந்தச் செயலியும் உங்கள் OTP அல்லது PIN ஐக் கேட்காது.",
    hi: "कोई भी असली ऐप कभी आपका OTP या PIN नहीं माँगता।",
  },
  remote_app: MESSAGES.safetyExtraRemoteApp,
  money_pressure: MESSAGES.safetyExtraMoneyPressure,
};

export function SafetyCard({
  lang,
  reason,
  paired = false,
  guideId = null,
  stepId = null,
  inline = false,
  onContinue,
  onFallbackToHandoff,
}: SafetyCardProps) {
  const [sending, setSending] = useState(false);
  const [sentToFamily, setSentToFamily] = useState(false);
  const [unreachable, setUnreachable] = useState(false);

  const reasonLine = reason ? REASON_LINES[reason][lang] : REASON_LINES.otp_pin[lang];

  async function handleTellFamily() {
    if (!paired) {
      onFallbackToHandoff?.();
      return;
    }

    setSending(true);
    setUnreachable(false);
    const res = await sendAlert({
      kind: "scam",
      reason: reason ?? undefined,
      guideId: guideId ?? undefined,
      stepId: stepId ?? undefined,
    });
    setSending(false);

    if (res.ok) {
      setSentToFamily(true);
      return;
    }

    // No connection at all: stay here and offer Try again + WhatsApp.
    if (res.code === "network_error") {
      setUnreachable(true);
      return;
    }

    // Any other failure: fall back to the existing WhatsApp hand-off.
    onFallbackToHandoff?.();
  }

  return (
    <motion.section
      role="alert"
      aria-label="Safety warning card"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 26, stiffness: 250 }}
      className={`${
        inline
          ? "relative w-full rounded-3xl border-2 border-[#9E1629]"
          : "absolute inset-x-0 bottom-0 z-40 max-h-[88%] rounded-t-3xl border-t-4 border-[#9E1629]"
      } flex flex-col gap-4 overflow-y-auto bg-rose p-5 text-white shadow-2xl`}
    >
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-1 h-9 w-9 shrink-0 text-white" aria-hidden="true" />
        <h2 className="text-[24px] font-extrabold leading-snug">
          {MESSAGES.safetyBase[lang]}
        </h2>
      </div>

      <p className="rounded-2xl bg-black/20 p-3 text-[18px] font-bold leading-relaxed text-white">
        {reasonLine}
      </p>

      <div className="flex flex-col gap-3">
        <a
          href="tel:1930"
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-[18px] font-extrabold text-[#9E1629] shadow"
        >
          <Phone className="h-6 w-6" aria-hidden="true" />
          <span>1930</span>
        </a>

        {sentToFamily ? (
          <div className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-[#0E9F8E] px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow">
            <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.familyHasBeenTold[lang]}</span>
          </div>
        ) : (
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleTellFamily()}
            aria-label={MESSAGES.tellMyFamilyBtn[lang]}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-[#8C1123] px-5 py-3 text-[18px] font-extrabold text-white shadow hover:bg-[#740C1B] disabled:opacity-60"
          >
            <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{sending ? "..." : MESSAGES.tellMyFamilyBtn[lang]}</span>
          </button>
        )}

        <SlowActionNotice busy={sending} lang={lang} />

        {unreachable && !sentToFamily && (
          <AlertSendFailed
            lang={lang}
            whatsappMessage={buildHandoffMessage(lang, "", "", "scam")}
            retrying={sending}
            onRetry={() => void handleTellFamily()}
          />
        )}

        <button
          type="button"
          onClick={onContinue}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-white bg-transparent px-5 py-3 text-[18px] font-bold text-white hover:bg-white/15"
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>I understand, continue</span>
        </button>
      </div>
    </motion.section>
  );
}
