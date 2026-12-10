/**
 * Shown when an alert to the family could not be sent (offline, timeout, server down):
 * "Couldn't reach your family." with "Try again", "Call <first contact>" (or list when
 * several contacts exist), and "Send on WhatsApp" (prefilled with the same message).
 */
"use client";

import { MessageCircle, Phone, RotateCcw } from "lucide-react";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { formatCallPersonBtn, MESSAGES } from "@/lib/messages";
import { telHref, waHref } from "@/lib/phone";
import { loadPrefs, normalizeWhatsAppPhone } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

/**
 * Builds the wa.me link. Uses the first WhatsApp-enabled server contact when available,
 * else legacy local settings number if consented, otherwise generic wa.me?text=...
 */
export function buildWhatsAppHref(
  message: string,
  contacts: readonly FamilyContactView[] = []
): string {
  const firstWa = contacts.find((c) => c.whatsapp && c.phone);
  if (firstWa) {
    return waHref(firstWa.phone, message);
  }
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
  /** Optional server-backed family contacts for one-tap Call alongside WhatsApp. */
  contacts?: readonly FamilyContactView[];
  retrying?: boolean;
  onRetry: () => void;
}

export function AlertSendFailed({
  lang,
  whatsappMessage,
  whatsappHref,
  contacts = [],
  retrying = false,
  onRetry,
}: AlertSendFailedProps) {
  const href = whatsappHref ?? buildWhatsAppHref(whatsappMessage, contacts);
  const firstContact = contacts[0] ?? null;

  return (
    <div
      role="alert"
      className="space-y-3 rounded-2xl border-2 border-saffron bg-[#FFF1DC] p-4 text-[#1A1F36]"
    >
      <p className="text-[20px] font-extrabold text-[#7A3E00]">
        {MESSAGES.couldNotReachFamily[lang]}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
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

        {firstContact && (
          <a
            href={telHref(firstContact.phone)}
            aria-label={formatCallPersonBtn(lang, firstContact.name)}
            className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-extrabold text-white shadow"
          >
            <Phone className="h-5 w-5" aria-hidden="true" />
            <span>{formatCallPersonBtn(lang, firstContact.name)}</span>
          </a>
        )}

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

      {contacts.length > 1 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {contacts.slice(1).map((c) => (
            <a
              key={c.id}
              href={telHref(c.phone)}
              aria-label={formatCallPersonBtn(lang, c.name)}
              className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/25 bg-white px-4 py-2 text-[17px] font-extrabold text-[#2B3A8F]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              <span>{formatCallPersonBtn(lang, c.name)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
