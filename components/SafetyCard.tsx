/**
 * Safety warning card (the only place danger kumkum red is used), inline on "/" or
 * rising smoothly (400ms ease-out) over the practice bottom sheet. Strictly sans typography
 * throughout so safety words stay plain and scannable. Never shakes, flashes, glows, or
 * auto-listens; puts role="alert" on the urgent heading only.
 */
"use client";

import { useRef, useState } from "react";
import { Check, CheckCircle2, Phone, ShieldAlert, Users } from "lucide-react";
import { motion } from "framer-motion";
import { AlertSendFailed } from "@/components/AlertSendFailed";
import { buildHandoffMessage } from "@/components/FamilyHandoff";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { buttonClasses } from "@/components/ui/Button";
import { sendAlert } from "@/lib/elderClient";
import { MESSAGES } from "@/lib/messages";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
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

  const primaryReason = reason
    ? REASON_LINES[reason][lang]
    : REASON_LINES.otp_pin[lang];
  const numberedReasons =
    reason && reason !== "otp_pin"
      ? [primaryReason, REASON_LINES.otp_pin[lang]]
      : [primaryReason];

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
      aria-label="Safety warning card"
      initial={inline ? { opacity: 0, y: MOTION_TIMINGS.cardFadeUpY } : { y: "100%" }}
      animate={inline ? { opacity: 1, y: 0 } : { y: 0 }}
      exit={inline ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: MOTION_TIMINGS.sheetSlideSec, ease: EASE_OUT }}
      className={`${
        inline
          ? "relative w-full rounded-[24px] border border-danger/40"
          : "absolute inset-x-0 bottom-0 z-40 max-h-[88%] rounded-t-[24px] border-t border-danger/40 pb-[calc(20px+env(safe-area-inset-bottom))]"
      } flex flex-col gap-4 overflow-y-auto overscroll-contain border-l-4 border-l-danger bg-surface p-5 text-ink shadow-soft`}
    >
      <div className="flex flex-col items-start gap-3 sm:flex-row">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-danger-soft text-danger-ink">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2
          role="alert"
          className="type-body min-w-0 break-words font-bold text-danger-ink"
        >
          {MESSAGES.safetyBase[lang]}
        </h2>
      </div>

      <div className="space-y-2 rounded-control bg-danger-soft p-4">
        <p className="text-[18px] font-bold text-danger-ink">
          {MESSAGES.scamWhyStoppedTitle[lang]}
        </p>
        <ol className="space-y-1.5 text-[18px] font-bold text-ink">
          {numberedReasons.map((line, index) => (
            <li key={line} className="flex items-start gap-2">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-danger text-[14px] font-bold text-white">
                {index + 1}
              </span>
              <span className="min-w-0 break-words">{line}</span>
            </li>
          ))}
        </ol>
      </div>

      <p className="type-body font-bold text-ink">
        {MESSAGES.scamRightThingLine[lang]}
      </p>

      <div className="flex flex-col gap-3">
        {/* One primary action: alert family immediately */}
        {sentToFamily ? (
          <div className="space-y-1 rounded-control border border-success/30 bg-success-soft px-5 py-3 text-success-ink">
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
            aria-label={MESSAGES.scamTellFamilyNowBtn[lang]}
            className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-danger bg-danger px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-white transition-[colors,transform] duration-100 ease-out hover:bg-danger-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none"
          >
            <Users className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{sending ? "..." : MESSAGES.scamTellFamilyNowBtn[lang]}</span>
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

        {/* Secondary outline helpline link */}
        <a
          href="tel:1930"
          aria-label="Call 1930"
          className="inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-control border border-danger bg-surface px-5 py-3 text-[calc(20px*var(--text-scale))] font-bold text-danger-ink transition-[colors,transform] duration-100 ease-out hover:bg-danger-soft active:scale-[0.98] motion-reduce:transform-none"
        >
          <Phone className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>Call 1930</span>
        </a>
        <p className="type-meta text-muted">{MESSAGES.helplineLine[lang]} 1930.</p>

        <button
          type="button"
          onClick={onContinue}
          aria-label="I understand, continue"
          className={buttonClasses("ghost", "elder", true)}
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>{MESSAGES.safetyContinueBtn[lang]}</span>
        </button>
      </div>
    </motion.section>
  );
}
