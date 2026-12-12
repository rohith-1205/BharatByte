/**
 * Family handoff card rendered over the bottom sheet.
 * When paired (for help requests), provides a primary "Send to my family" button
 * that posts a structured alert to /api/alerts, keeping WhatsApp as secondary
 * ("Also send on WhatsApp"). When unpaired, keeps the WhatsApp flow.
 * If the alert cannot be sent: "Couldn't reach your family." with "Try again" and
 * "Send on WhatsApp"; a slow send (> 1.5s) shows a calm "Connecting..." notice.
 */
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  Link2,
  MessageCircle,
  Phone,
  Send,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { motion } from "framer-motion";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { sendAlert } from "@/lib/elderClient";
import { formatCallPersonBtn, MESSAGES } from "@/lib/messages";
import { telHref, waHref } from "@/lib/phone";
import { normalizeWhatsAppPhone } from "@/lib/prefs";
import { AlertSendFailed } from "@/components/AlertSendFailed";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

export type HandoffSituation = "stuck" | "scam";


const SCAM_MESSAGE: Record<Lang, string> = {
  en: "Someone called asking for my OTP or PIN. Please call me now.",
  ta: "யாரோ போன் செய்து என் OTP அல்லது PIN கேட்கிறார்கள். உடனே என்னை அழைக்கவும்.",
  hi: "किसी ने कॉल करके मेरा OTP या PIN माँगा है। कृपया मुझे अभी कॉल करें।",
};

interface FamilyHandoffProps {
  lang: Lang;
  appName?: string;
  stepName: string;
  situation?: HandoffSituation;
  paired?: boolean;
  guideId?: string | null;
  stepId?: string | null;
  inline?: boolean;
  contacts?: readonly FamilyContactView[];
  contactName: string;
  contactPhone: string;
  contactConsent: boolean;
  onCancel: () => void;
  onOpenSettings: () => void;
}

/**
 * Formats the localized WhatsApp help message for either a stuck step or a scam call.
 */
export function buildHandoffMessage(
  lang: Lang,
  appName: string,
  stepName: string,
  situation: HandoffSituation = "stuck"
): string {
  if (situation === "scam") {
    return SCAM_MESSAGE[lang];
  }
  const safeStep = redact(stepName);
  const safeApp = redact(appName);
  if (lang === "ta") {
    return `${safeApp} இல் '${safeStep}' படியில் மாட்டிக்கொண்டேன். தயவுசெய்து எனக்கு அழைக்கவும்.`;
  }
  if (lang === "hi") {
    return `मैं ${safeApp} पर '${safeStep}' वाले कदम पर अटक गया हूँ। कृपया मुझे कॉल करें।`;
  }
  return `I'm stuck at the ${safeStep} step on ${safeApp}. Please call me.`;
}

export function FamilyHandoff({
  lang,
  appName = "this app",
  stepName,
  situation = "stuck",
  paired = false,
  guideId = null,
  stepId = null,
  inline = false,
  contacts = [],
  contactName,
  contactPhone,
  contactConsent,
  onCancel,
  onOpenSettings,
}: FamilyHandoffProps) {
  const [sendingAlert, setSendingAlert] = useState(false);
  const sendingAlertRef = useRef(false);
  const [alertSent, setAlertSent] = useState(false);
  const [alertFailed, setAlertFailed] = useState(false);

  const firstContact = contacts[0] ?? null;
  const waServerContact = contacts.find((c) => c.whatsapp && c.phone) ?? null;
  const cleanPhone = normalizeWhatsAppPhone(contactPhone);
  const canSendWhatsApp =
    Boolean(waServerContact) || (contactConsent && cleanPhone.length >= 8);
  const showPairedPrimary = paired && situation === "stuck";
  const previewName = firstContact?.name ?? contactName;
  const previewMessage = buildHandoffMessage(lang, appName, stepName, situation);
  const waUrl = waServerContact
    ? waHref(waServerContact.phone, previewMessage)
    : `https://wa.me/${cleanPhone}?text=${encodeURIComponent(previewMessage)}`;

  async function handleSendToFamily() {
    if (sendingAlertRef.current) return;
    sendingAlertRef.current = true;
    setSendingAlert(true);
    setAlertFailed(false);
    const res = await sendAlert({
      kind: "help",
      guideId: guideId ?? undefined,
      stepId: stepId ?? undefined,
    }).finally(() => {
      sendingAlertRef.current = false;
    });
    setSendingAlert(false);

    if (res.ok) {
      setAlertSent(true);
      return;
    }

    // Offline, timeout or server error: offer Try again + WhatsApp.
    setAlertFailed(true);
  }

  return (
    <motion.section
      aria-label="Family handoff"
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      className={`${
        inline
          ? "relative w-full rounded-card border border-line"
          : "absolute inset-x-0 bottom-0 z-40 max-h-[85%] rounded-t-card border-t border-line"
      } flex flex-col gap-4 overflow-y-auto border-l-4 border-l-success bg-surface p-5 text-ink shadow-soft`}
    >
      {/* Teal = family */}
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-success/10 text-success-ink">
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="text-[24px] font-semibold text-ink">
          Ask Family for Help
        </h2>
      </div>

      <div className="rounded-control border border-success/40 bg-page p-4">
        <p className="text-[20px] font-bold text-primary">
          Message preview{previewName ? ` for ${previewName}` : ""}:
        </p>
        <p className="mt-1 text-[20px] font-medium leading-relaxed text-ink">
          {previewMessage}
        </p>
      </div>

      {!canSendWhatsApp && !showPairedPrimary && (
        <div className="space-y-3 rounded-control border border-line bg-warning-soft p-4 text-[20px] font-medium text-ink">
          <p>{MESSAGES.connectHelpUnpaired[lang]}</p>
          <p>
            No saved family contact or consent yet. Open{" "}
            <strong>Settings</strong> (gear icon at top) to add a WhatsApp
            number and tick the consent box.
          </p>
          <Link
            href="/connect"
            aria-label={MESSAGES.connectBtn[lang]}
            className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft"
          >
            <Link2 className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{MESSAGES.connectBtn[lang]}</span>
          </Link>
        </div>
      )}

      <SlowActionNotice busy={sendingAlert} lang={lang} />

      {alertFailed && !alertSent && (
        <AlertSendFailed
          lang={lang}
          whatsappMessage={previewMessage}
          whatsappHref={canSendWhatsApp ? waUrl : undefined}
          contacts={contacts}
          retrying={sendingAlert}
          onRetry={() => void handleSendToFamily()}
        />
      )}

      <div className="flex flex-col gap-3">
        {firstContact && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {contacts.map((contact) => (
              <a
                key={contact.id}
                href={telHref(contact.phone)}
                aria-label={formatCallPersonBtn(lang, contact.name)}
                className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft"
              >
                <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{formatCallPersonBtn(lang, contact.name)}</span>
              </a>
            ))}
          </div>
        )}
        {showPairedPrimary &&
          (alertSent ? (
            <div className="rounded-control bg-success/20 px-5 py-3 text-success-ink space-y-1">
              <div className="flex items-center justify-center gap-2 text-[20px] font-bold">
                <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>{MESSAGES.familyHasBeenTold[lang]}</span>
              </div>
              <p className="text-center text-[18px] font-medium text-ink">
                {MESSAGES.familyMessageSentReceipt[lang]}
              </p>
            </div>
          ) : (
            <button
              type="button"
              disabled={sendingAlert}
              onClick={() => void handleSendToFamily()}
              aria-label={MESSAGES.sendToMyFamilyBtn[lang]}
              className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft disabled:opacity-60 hover:bg-primary-hover"
            >
              <Send className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {sendingAlert ? "..." : MESSAGES.sendToMyFamilyBtn[lang]}
              </span>
            </button>
          ))}

        {canSendWhatsApp ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control px-5 py-3 text-[20px] font-bold shadow-soft ${
              showPairedPrimary
                ? "border-2 border-success bg-white text-success-ink"
                : "bg-primary text-white"
            }`}
          >
            <ExternalLink className="h-6 w-6" aria-hidden="true" />
            <span>
              {showPairedPrimary
                ? MESSAGES.alsoSendOnWhatsApp[lang]
                : "Send on WhatsApp"}
            </span>
          </a>
        ) : (
          !showPairedPrimary && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-5 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover"
            >
              <SettingsIcon className="h-6 w-6" aria-hidden="true" />
              <span>Open Settings</span>
            </button>
          )
        )}

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control border border-primary/30 bg-surface px-5 py-3 text-[20px] font-bold text-ink"
        >
          <X className="h-6 w-6" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>
    </motion.section>
  );
}
