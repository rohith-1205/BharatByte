/**
 * "Ask my family to teach me" card, shown under the "I don't know that task yet"
 * reply on a PAIRED phone. Flow: big button -> preview of exactly what will be sent
 * ("I'll send your family: '<request>'") with Send / Cancel -> POST /api/alerts
 * { kind: "teach", requestText } -> calm "I've asked your family" confirmation.
 * The request text arrives already redacted, trimmed to 80 chars and safety-checked.
 * If the family cannot be reached: "Couldn't reach your family." + Try again + WhatsApp.
 */
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, GraduationCap, Link2, Phone, Send, X } from "lucide-react";
import { motion } from "framer-motion";
import { EASE_OUT, MOTION_TIMINGS } from "@/lib/motion";
import { AlertSendFailed } from "@/components/AlertSendFailed";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { sendAlert } from "@/lib/elderClient";
import { formatCallPersonBtn, MESSAGES } from "@/lib/messages";
import { telHref } from "@/lib/phone";
import type { Lang } from "@/lib/types";

interface AskFamilyToTeachProps {
  lang: Lang;
  /** Cleaned request text (see lib/teachRequest.ts). */
  requestText: string;
  /** Optional custom label (defaults to "Ask my family to teach me"). */
  buttonLabel?: string;
  /** Server-backed family contacts for direct calling next to fallback WhatsApp. */
  contacts?: readonly FamilyContactView[];
}

/** Where the elder is in the ask-to-teach flow. */
type Phase = "offer" | "preview" | "sending" | "sent" | "failed";
type FailureKind = "unauthorized" | "bad_request" | "network";

export function AskFamilyToTeach({
  lang,
  requestText,
  buttonLabel,
  contacts = [],
}: AskFamilyToTeachProps) {
  const label = buttonLabel ?? MESSAGES.askFamilyToTeachBtn[lang];
  const [phase, setPhase] = useState<Phase>("offer");
  const sendingRef = useRef(false);
  const [failureKind, setFailureKind] = useState<FailureKind>("network");

  async function handleSend() {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setPhase("sending");
    const res = await sendAlert({ kind: "teach", requestText }).finally(() => {
      sendingRef.current = false;
    });
    if (res.ok) {
      setPhase("sent");
      return;
    }

    if (res.status === 401) {
      setFailureKind("unauthorized");
    } else if (res.status === 400) {
      setFailureKind("bad_request");
    } else {
      setFailureKind("network");
    }
    setPhase("failed");
  }

  // 1) Done: calm confirmation in teal.
  if (phase === "sent") {
    return (
      <motion.div
        role="status"
        initial={{ opacity: 0, y: MOTION_TIMINGS.cardFadeUpY }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: MOTION_TIMINGS.cardFadeUpSec, ease: EASE_OUT }}
        className="bg-surface mt-3 flex items-start gap-3 rounded-card border border-success p-4 shadow-soft"
      >
        <CheckCircle2
          className="mt-1 h-8 w-8 shrink-0 text-success"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="text-[22px] leading-snug font-bold text-success-ink">
            {MESSAGES.teachRequestSent[lang]}
          </p>
          <p className="text-[18px] font-medium text-ink">
            {MESSAGES.familyMessageSentReceipt[lang]}
          </p>
        </div>
      </motion.div>
    );
  }

  // 2) First look: one big, friendly button.
  if (phase === "offer") {
    return (
      <button
        type="button"
        onClick={() => setPhase("preview")}
        aria-label={label}
        className="mt-3 inline-flex min-h-16 w-full items-center justify-center gap-3 rounded-control border border-success-strong bg-surface px-5 py-3 text-[20px] font-bold text-success-ink transition-colors duration-150 ease-calm hover:bg-success-soft"
      >
        <GraduationCap
          className="h-7 w-7 shrink-0 text-primary"
          aria-hidden="true"
        />
        <span>{label}</span>
      </button>
    );
  }

  // 3) Preview: show exactly what will be sent, then Send or Cancel.
  const isSending = phase === "sending";
  return (
    <motion.section
      aria-label={MESSAGES.askFamilyToTeachBtn[lang]}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-surface mt-3 space-y-4 rounded-card border border-primary/30 p-5 shadow-soft"
    >
      <p className="text-[24px] leading-snug font-bold text-primary">
        {MESSAGES.teachPreviewIntro[lang]}
      </p>
      <blockquote
        data-testid="teach-preview-text"
        className="rounded-control border-l-4 bg-surface px-4 py-3 text-[22px] font-bold break-words text-ink border border-line border-l-primary"
      >
        &lsquo;{requestText}&rsquo;
      </blockquote>

      <SlowActionNotice busy={isSending} lang={lang} />

      {phase === "failed" && failureKind === "unauthorized" && (
        <div
          role="alert"
          className="space-y-3 rounded-control border border-warning/30 bg-warning-soft p-4"
        >
          <p className="text-[20px] leading-snug font-bold text-ink">
            {MESSAGES.teachNotConnectedError[lang]}
          </p>
          <Link
            href="/connect"
            aria-label={MESSAGES.connectAgainBtn[lang]}
            className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft"
          >
            <Link2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.connectAgainBtn[lang]}</span>
          </Link>
        </div>
      )}

      {phase === "failed" && failureKind === "bad_request" && (
        <div
          role="alert"
          className="rounded-control border border-warning/30 bg-warning-soft p-4"
        >
          <p className="text-[20px] leading-snug font-bold text-ink">
            {MESSAGES.teachBadRequestError[lang]}
          </p>
        </div>
      )}

      {phase === "failed" && failureKind === "network" && (
        <AlertSendFailed
          lang={lang}
          whatsappMessage={`${MESSAGES.askFamilyToTeachBtn[lang]}: ${requestText}`}
          contacts={contacts}
          onRetry={() => void handleSend()}
        />
      )}

      {contacts.length > 0 && phase !== "failed" && (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {contacts.map((contact) => (
            <a
              key={contact.id}
              href={telHref(contact.phone)}
              aria-label={formatCallPersonBtn(lang, contact.name)}
              className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control border border-success bg-surface px-4 py-2 text-[20px] font-bold text-success-ink"
            >
              <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{formatCallPersonBtn(lang, contact.name)}</span>
            </a>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        {phase !== "failed" && (
          <button
            type="button"
            disabled={isSending}
            onClick={() => void handleSend()}
            aria-label={MESSAGES.teachSendBtn[lang]}
            className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[22px] font-bold text-white shadow-soft transition-colors disabled:opacity-60 hover:bg-primary-hover"
          >
            <Send className="h-6 w-6" aria-hidden="true" />
            <span>
              {isSending
                ? MESSAGES.teachSending[lang]
                : MESSAGES.teachSendBtn[lang]}
            </span>
          </button>
        )}
        <button
          type="button"
          disabled={isSending}
          onClick={() => setPhase("offer")}
          aria-label={MESSAGES.teachCancelBtn[lang]}
          className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control border border-primary/30 bg-surface px-5 py-3 text-[20px] font-bold text-primary disabled:opacity-60"
        >
          <X className="h-6 w-6" aria-hidden="true" />
          <span>{MESSAGES.teachCancelBtn[lang]}</span>
        </button>
      </div>
    </motion.section>
  );
}
