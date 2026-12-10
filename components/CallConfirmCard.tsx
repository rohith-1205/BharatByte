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
      className="space-y-4 rounded-3xl border-4 border-[#0E9F8E] bg-white p-6 text-[#1A1F36] shadow-2xl"
    >
      <div className="space-y-1 text-center">
        <p className="text-[26px] leading-snug font-extrabold text-[#2B3A8F]">
          {title}
        </p>
        <p className="text-[20px] font-bold text-[#3B4256]">
          {formatPhoneForDisplay(contact.phone)}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <a
          href={href}
          aria-label={title}
          onClick={onCancel}
          className="inline-flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[22px] font-extrabold text-[#062B27] shadow-md"
        >
          <Phone className="h-7 w-7 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.callBtn[lang]}</span>
        </a>

        <button
          type="button"
          onClick={onCancel}
          aria-label={MESSAGES.teachCancelBtn[lang]}
          className="inline-flex min-h-[64px] items-center justify-center gap-2 rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-5 py-3 text-[20px] font-extrabold text-[#2B3A8F]"
        >
          <X className="h-6 w-6 shrink-0" aria-hidden="true" />
          <span>{MESSAGES.teachCancelBtn[lang]}</span>
        </button>
      </div>
    </motion.section>
  );
}
