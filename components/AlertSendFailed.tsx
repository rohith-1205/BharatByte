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
      className="space-y-3 rounded-control border border-warning/30 bg-warning-soft p-4 text-ink"
    >
      <p className="text-[20px] font-bold text-warning-ink">
        {MESSAGES.couldNotReachFamily[lang]}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          aria-label={MESSAGES.tryAgainBtn[lang]}
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft disabled:opacity-60 hover:bg-primary-hover"
        >
          <RotateCcw className="h-5 w-5" aria-hidden="true" />
          <span>{MESSAGES.tryAgainBtn[lang]}</span>
        </button>

        {firstContact && (
          <a
            href={telHref(firstContact.phone)}
            aria-label={formatCallPersonBtn(lang, firstContact.name)}
            className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft"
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
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[18px] font-bold text-white shadow-soft hover:bg-primary-hover"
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
              className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-primary/25 bg-surface px-4 py-2 text-[17px] font-bold text-primary"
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
