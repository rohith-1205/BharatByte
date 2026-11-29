/**
 * WhatsApp Family Message Draft panel.
 * Lets the elder review, copy, or open a pre-filled WhatsApp message to family.
 * Automatically redacts any 4-8 digit numbers before display or sharing.
 */
"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";
import { motion } from "framer-motion";
import {
  buildWhatsAppFamilyDraft,
  type WhatsAppDraftReason,
} from "@/lib/whatsapp";
import type { LanguageCode } from "@/lib/types";

interface WhatsAppDraftModalProps {
  isOpen: boolean;
  language: LanguageCode;
  reason: WhatsAppDraftReason;
  addressLabel: string;
  onChangeReason: (reason: WhatsAppDraftReason) => void;
  onClose: () => void;
}

export function WhatsAppDraftModal({
  isOpen,
  language,
  reason,
  addressLabel,
  onChangeReason,
  onClose,
}: WhatsAppDraftModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const draft = buildWhatsAppFamilyDraft({
    language,
    reason,
    addressLabel,
  });

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(draft.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const reasonButtons: Array<{ id: WhatsAppDraftReason; label: string }> = [
    { id: "address_updated", label: "Address Updated" },
    { id: "need_help", label: "Need Family Help" },
    { id: "scam_alert", label: "Suspicious Scam Alert" },
  ];

  return (
    <motion.section
      aria-label="WhatsApp Family Message Draft"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-3xl border-4 border-[#0E9F8E] bg-white p-6 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MessageCircle
            className="h-8 w-8 text-[#0A6E62]"
            aria-hidden="true"
          />
          <h2 className="text-[24px] font-extrabold text-[#1A1F36]">
            WhatsApp Draft for Family
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#1A1F36]/30 bg-[#FFF8EE] px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
          <span>Close</span>
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {reasonButtons.map((btn) => {
          const active = reason === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onChangeReason(btn.id)}
              className={`inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-[18px] font-bold ${
                active
                  ? "border-[#2B3A8F] bg-[#2B3A8F] text-white"
                  : "border-[#2B3A8F]/30 bg-[#FFF8EE] text-[#1A1F36]"
              }`}
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 rounded-2xl border-2 border-[#0E9F8E]/40 bg-[#FFF8EE] p-4">
        <p className="text-[18px] font-medium leading-relaxed text-[#1A1F36]">
          {draft.message}
        </p>
        {draft.hadRedaction && (
          <p className="mt-2 text-[18px] font-bold text-[#2B3A8F]">
            Privacy check: 4–8 digit numbers were removed automatically.
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl border-2 border-[#2B3A8F] bg-white px-5 py-3 text-[18px] font-bold text-[#2B3A8F]"
        >
          {copied ? (
            <Check className="h-6 w-6" aria-hidden="true" />
          ) : (
            <Copy className="h-6 w-6" aria-hidden="true" />
          )}
          <span>{copied ? "Copied!" : "Copy Message"}</span>
        </button>

        <a
          href={draft.waLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[56px] items-center gap-2 rounded-2xl bg-[#0E9F8E] px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow"
        >
          <ExternalLink className="h-6 w-6" aria-hidden="true" />
          <span>Open in WhatsApp</span>
        </a>
      </div>
    </motion.section>
  );
}
