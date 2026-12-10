/**
 * Family handoff card rendered over the bottom sheet.
 * When paired (for help requests), provides a primary "Send to my family" button
 * that posts a structured alert to /api/alerts, keeping WhatsApp as secondary
 * ("Also send on WhatsApp"). When unpaired, keeps the WhatsApp flow.
 * If the alert cannot be sent: "Couldn't reach your family." with "Try again" and
 * "Send on WhatsApp"; a slow send (> 1.5s) shows a calm "Connecting..." notice.
 */
"use client";

import { useState } from "react";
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
    setSendingAlert(true);
    setAlertFailed(false);
    const res = await sendAlert({
      kind: "help",
      guideId: guideId ?? undefined,
      stepId: stepId ?? undefined,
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
      transition={{ type: "spring", damping: 26, stiffness: 250 }}
      className={`${
        inline
          ? "relative w-full rounded-3xl border-2 border-teal"
          : "absolute inset-x-0 bottom-0 z-40 max-h-[85%] rounded-t-3xl border-t-4 border-teal"
      } flex flex-col gap-4 overflow-y-auto bg-white p-5 text-[#1A1F36] shadow-2xl`}
    >
      <div className="flex items-center gap-3">
        <MessageCircle className="h-7 w-7 text-[#0A6E62]" aria-hidden="true" />
        <h2 className="text-[24px] font-extrabold text-indigo">
          Ask Family for Help
        </h2>
      </div>

      <div className="rounded-2xl border-2 border-teal/40 bg-cream p-4">
        <p className="text-[18px] font-bold text-indigo">
          Message preview{previewName ? ` for ${previewName}` : ""}:
        </p>
        <p className="mt-1 text-[18px] font-medium leading-relaxed text-[#1A1F36]">
          {previewMessage}
        </p>
      </div>

      {!canSendWhatsApp && !showPairedPrimary && (
        <div className="space-y-3 rounded-2xl border-2 border-saffron bg-saffron/15 p-4 text-[18px] font-medium text-[#1A1F36]">
          <p>{MESSAGES.connectHelpUnpaired[lang]}</p>
          <p>
            No saved family contact or consent yet. Open{" "}
            <strong>Settings</strong> (gear icon at top) to add a WhatsApp
            number and tick the consent box.
          </p>
          <Link
            href="/connect"
            aria-label={MESSAGES.connectBtn[lang]}
            className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo px-5 py-3 text-[20px] font-extrabold text-white shadow-sm"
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
                className="inline-flex min-h-[60px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2B3A8F] px-5 py-3 text-[18px] font-extrabold text-white shadow"
              >
                <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{formatCallPersonBtn(lang, contact.name)}</span>
              </a>
            ))}
          </div>
        )}
        {showPairedPrimary &&
          (alertSent ? (
            <div className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal/20 px-5 py-3 text-[18px] font-extrabold text-[#065E53]">
              <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden="true" />
              <span>{MESSAGES.familyHasBeenTold[lang]}</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={sendingAlert}
              onClick={() => void handleSendToFamily()}
              aria-label={MESSAGES.sendToMyFamilyBtn[lang]}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-5 py-3 text-[18px] font-extrabold text-[#062B27] shadow disabled:opacity-60"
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
            className={`inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-[18px] font-extrabold shadow ${
              showPairedPrimary
                ? "border-2 border-teal bg-white text-[#065E53]"
                : "bg-teal text-[#062B27]"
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
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow"
            >
              <SettingsIcon className="h-6 w-6" aria-hidden="true" />
              <span>Open Settings</span>
            </button>
          )
        )}

        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo/30 bg-white px-5 py-3 text-[18px] font-bold text-[#1A1F36]"
        >
          <X className="h-6 w-6" aria-hidden="true" />
          <span>Cancel</span>
        </button>
      </div>
    </motion.section>
  );
}
