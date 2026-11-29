/**
 * Full-width rose (#D7263D) safety warning card rendered over the bottom sheet.
 * Displays a calm shield icon, large safety warning, reason line, 1930 call link,
 * and an "I understand, continue" button to return safely to the guide.
 */
"use client";

import { Check, Phone, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { MESSAGES } from "@/lib/messages";
import type { SafetyReason } from "@/lib/safety";
import type { Lang, LocalText } from "@/lib/types";

interface SafetyCardProps {
  lang: Lang;
  reason: SafetyReason | null;
  onContinue: () => void;
}

const REASON_LINES: Record<SafetyReason, LocalText> = {
  otp_pin: {
    en: "No food or delivery app ever needs your OTP or PIN to change an address.",
    ta: "முகவரி மாற்ற எந்தச் செயலியும் உங்கள் OTP அல்லது PIN ஐக் கேட்காது.",
    hi: "पता बदलने के लिए कोई भी ऐप कभी आपका OTP या PIN नहीं माँगता।",
  },
  remote_app: MESSAGES.safetyExtraRemoteApp,
  money_pressure: MESSAGES.safetyExtraMoneyPressure,
};

export function SafetyCard({ lang, reason, onContinue }: SafetyCardProps) {
  const reasonLine = reason ? REASON_LINES[reason][lang] : REASON_LINES.otp_pin[lang];

  return (
    <motion.section
      role="alert"
      aria-label="Safety warning card"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 26, stiffness: 250 }}
      className="absolute inset-x-0 bottom-0 z-40 flex max-h-[88%] flex-col gap-4 overflow-y-auto rounded-t-3xl border-t-4 border-[#9E1629] bg-rose p-5 text-white shadow-2xl"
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
