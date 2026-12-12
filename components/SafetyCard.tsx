/**
 * Safety warning card (the only place the danger red is used), inline on "/" or
 * over the practice bottom sheet. Shows a shield icon, the warning, a reason line, the 1930 call link,
 * a "Tell my family" button (sending a scam alert if paired, or falling back to
 * FamilyHandoff WhatsApp), and an "I understand, continue" button.
 * If the family cannot be reached at all (offline / timeout), it shows
 * "Couldn't reach your family." with "Try again" and "Send on WhatsApp" in place.
 */
"use client";

import { useRef, useState } from "react";
import { Check, CheckCircle2, Phone, ShieldAlert, Users } from "lucide-react";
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
  const sendingRef = useRef(false);
  const [sentToFamily, setSentToFamily] = useState(false);
  const [unreachable, setUnreachable] = useState(false);

  const reasonLine = reason ? REASON_LINES[reason][lang] : REASON_LINES.otp_pin[lang];

  async function handleTellFamily() {
    if (!paired) {
      onFallbackToHandoff?.();
      return;
    }
    if (sendingRef.current) return;
    sendingRef.current = true;

    setSending(true);
    setUnreachable(false);
    const res = await sendAlert({
      kind: "scam",
      reason: reason ?? undefined,
      guideId: guideId ?? undefined,
      stepId: stepId ?? undefined,
    }).finally(() => {
      sendingRef.current = false;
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
      initial={inline ? { opacity: 0 } : { y: "100%" }}
      animate={inline ? { opacity: 1 } : { y: 0 }}
      exit={inline ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}
      className={`${
        inline
          ? "relative w-full rounded-card border border-danger/40"
          : "absolute inset-x-0 bottom-0 z-40 max-h-[88%] rounded-t-card border-t border-danger/40"
      } flex flex-col gap-4 overflow-y-auto border-l-4 border-l-danger bg-surface p-5 text-ink shadow-soft`}
    >
      <div className="flex flex-col items-start gap-3 sm:flex-row">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-danger/10 text-danger-ink">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="type-body min-w-0 break-words font-bold text-danger-ink">
          {MESSAGES.safetyBase[lang]}
        </h2>
      </div>

      <p className="type-body rounded-control bg-danger-soft p-3 font-bold text-danger-ink">
        {reasonLine}
      </p>

      <div className="flex flex-col gap-3">
        {/* The one primary action: call the national cyber-fraud helpline */}
        <a
          href="tel:1930"
          className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-danger bg-danger px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-white transition-colors duration-150 ease-calm hover:bg-danger-ink"
        >
          <Phone className="h-6 w-6" aria-hidden="true" />
          <span>1930</span>
        </a>
        <p className="type-meta text-muted">{MESSAGES.helplineLine[lang]} 1930.</p>

        {sentToFamily ? (
          <div className="rounded-control border border-success/30 bg-success-soft px-5 py-3 text-success-ink space-y-1">
            <div className="type-body flex items-center gap-2 font-bold">
              <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>{MESSAGES.familyHasBeenTold[lang]}</span>
            </div>
            <p className="text-[18px] font-medium text-ink">
              {MESSAGES.familyMessageSentReceipt[lang]}
            </p>
          </div>
        ) : (
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleTellFamily()}
            aria-label={MESSAGES.tellMyFamilyBtn[lang]}
            className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-line bg-surface px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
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
          aria-label="I understand, continue"
          className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-transparent px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-primary transition-colors duration-150 ease-calm hover:bg-primary-soft"
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>{MESSAGES.safetyContinueBtn[lang]}</span>
        </button>
      </div>
    </motion.section>
  );
}
