/**
 * Elder-friendly confirmation card for voice-initiated phone calls ("Call Rajan (Son)?").
 * NEVER auto-dials: the user must tap the green Call button (tel: link) explicitly.
 */
"use client";

import { Phone, X } from "lucide-react";
import { motion } from "framer-motion";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { formatCallConfirmTitle, MESSAGES } from "@/lib/messages";
import { formatPhoneForDisplay, telHref } from "@/lib/phone";
import type { Lang } from "@/lib/types";

interface CallConfirmCardProps {
  lang: Lang;
  contact: FamilyContactView;
  onCancel: () => void;
}

export function CallConfirmCard({
  lang,
  contact,
  onCancel,
}: CallConfirmCardProps) {
  const title = formatCallConfirmTitle(lang, contact.name, contact.relation);
  const href = telHref(contact.phone);

  return (
    <motion.section
      role="dialog"
      aria-modal="true"
      aria-label={title}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 rounded-card border border-line border-l-4 border-l-success bg-surface p-6 text-ink shadow-soft"
    >
      <div className="space-y-1 text-center">
        <p className="text-[28px] leading-snug font-bold text-primary">
          {title}
        </p>
        <p className="text-[20px] font-bold text-muted">
          {formatPhoneForDisplay(contact.phone)}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href={href}
          aria-label={title}
          onClick={onCancel}
          className="inline-flex min-h-[64px] items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[22px] font-bold text-white shadow-soft hover:bg-primary-hover"
        >
          <Phone className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.callBtn[lang]}</span>
        </a>

        <button
          type="button"
          onClick={onCancel}
          aria-label={MESSAGES.teachCancelBtn[lang]}
          className="inline-flex min-h-[64px] items-center justify-center gap-2 rounded-control border border-primary/30 bg-page px-5 py-3 text-[20px] font-bold text-primary"
        >
          <X className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.teachCancelBtn[lang]}</span>
        </button>
      </div>
    </motion.section>
  );
}
