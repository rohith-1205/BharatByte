/**
 * Safety-only scam warning banner rendered exclusively in rose (#D7263D).
 * Appears whenever OTP/PIN, screen-sharing, fake cashback, or payment scams are detected.
 */
"use client";

import { ShieldAlert, MessageCircle, XCircle } from "lucide-react";
import { motion } from "framer-motion";
import type { LanguageCode, SafetyAlert } from "@/lib/types";

interface ScamAlertBannerProps {
  alert: SafetyAlert;
  language: LanguageCode;
  onDismissSafety: () => void;
  onDraftFamilyAlert: () => void;
}

export function ScamAlertBanner({
  alert,
  language,
  onDismissSafety,
  onDraftFamilyAlert,
}: ScamAlertBannerProps) {
  if (alert.isSafe || !alert.title || !alert.warning) {
    return null;
  }

  return (
    <motion.section
      role="alert"
      aria-live="assertive"
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl border-4 border-[#9E1629] bg-[#D7263D] p-6 text-white shadow-lg"
    >
      <div className="flex items-start gap-4">
        <ShieldAlert
          className="mt-1 h-10 w-10 shrink-0 text-white"
          aria-hidden="true"
        />
        <div className="space-y-2">
          <h2 className="text-[26px] font-extrabold leading-tight">
            {alert.title[language]}
          </h2>
          <p className="text-[18px] font-medium leading-relaxed">
            {alert.warning[language]}
          </p>
          {alert.actionTip && (
            <p className="text-[18px] font-bold underline decoration-2 underline-offset-4">
              {alert.actionTip[language]}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onDraftFamilyAlert}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-white px-5 py-3 text-[18px] font-extrabold text-[#9E1629] shadow hover:bg-[#FFF8EE]"
        >
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
          <span>Alert Family on WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={onDismissSafety}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-white bg-transparent px-5 py-3 text-[18px] font-bold text-white hover:bg-white/15"
        >
          <XCircle className="h-6 w-6" aria-hidden="true" />
          <span>Close Popup &amp; Stay Safe</span>
        </button>
      </div>
    </motion.section>
  );
}
