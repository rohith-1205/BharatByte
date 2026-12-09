/**
 * Shown when an alert to the family could not be sent (offline, timeout, server down):
 * "Couldn't reach your family." with "Try again" and "Send on WhatsApp"
 * (the existing wa.me hand-off, prefilled with the same message).
 */
"use client";

import { MessageCircle, RotateCcw } from "lucide-react";
import { MESSAGES } from "@/lib/messages";
import { loadPrefs, normalizeWhatsAppPhone } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

/**
 * Builds the wa.me link. Uses the saved family number when the elder agreed to it;
 * otherwise wa.me lets the elder pick a contact in WhatsApp.
 */
export function buildWhatsAppHref(message: string): string {
  const prefs = loadPrefs();
  const phone = prefs.contactConsent
    ? normalizeWhatsAppPhone(prefs.contactPhone)
    : "";
  return `https://wa.me/${phone.length >= 8 ? phone : ""}?text=${encodeURIComponent(message)}`;
}

interface AlertSendFailedProps {
  lang: Lang;
  /** Text to prefill in WhatsApp. */
  whatsappMessage: string;
  /** Optional ready-made wa.me link (e.g. one that already uses the saved number). */
  whatsappHref?: string;
  retrying?: boolean;
  onRetry: () => void;
}

export function AlertSendFailed({
  lang,
  whatsappMessage,
  whatsappHref,
  retrying = false,
  onRetry,
}: AlertSendFailedProps) {
  const href = whatsappHref ?? buildWhatsAppHref(whatsappMessage);

  return (
    <div
      role="alert"
      className="space-y-3 rounded-2xl border-2 border-saffron bg-[#FFF1DC] p-4 text-[#1A1F36]"
    >
      <p className="text-[20px] font-extrabold text-[#7A3E00]">
        {MESSAGES.couldNotReachFamily[lang]}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          aria-label={MESSAGES.tryAgainBtn[lang]}
          className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow disabled:opacity-60"
        >
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.tryAgainBtn[lang]}</span>
        </button>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={MESSAGES.sendOnWhatsAppBtn[lang]}
          className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.sendOnWhatsAppBtn[lang]}</span>
        </a>
      </div>
    </div>
  );
}
