/**
 * Elder pairing claim page (/connect).
 * Displays trilingual instructions before connecting (since the elder's language
 * is not yet known), claims ?code=... or typed 3-word codes via POST /api/pair/claim,
 * then switches to the elder's returned language with a big button to open BharatByte.
 * Wakes the database on load and reassures the elder if connecting takes > 1.5s.
 */
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  HeartHandshake,
  Link2,
  MessageCircle,
  Phone,
} from "lucide-react";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { getMe } from "@/lib/elderClient";
import { claimPairingCode } from "@/lib/familyClient";
import { wakeDatabase } from "@/lib/net";
import { formatConnectedToFamily, MESSAGES } from "@/lib/messages";
import { formatPhoneForDisplay, telHref, waHref } from "@/lib/phone";
import { loadPrefs, savePrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

const CONNECT_LABEL_TRILINGUAL =
  "Connect / இணைக்கவும் / जुड़ें";

const OPEN_HOME_LABELS: Record<Lang, string> = {
  en: "Open BharatByte",
  ta: "BharatByte திறக்கவும்",
  hi: "BharatByte खोलें",
};

const TRILINGUAL_ERRORS = {
  expired: MESSAGES.connectErrorExpired,
  already_used: MESSAGES.connectErrorAlreadyUsed,
  bad_code: MESSAGES.connectErrorBadCode,
  rate_limited: MESSAGES.connectErrorRateLimited,
  not_configured: MESSAGES.connectErrorNotConfigured,
};

type ErrorKey = keyof typeof TRILINGUAL_ERRORS;

function ConnectPageContent() {
  const searchParams = useSearchParams();
  const urlCode = searchParams.get("code") ?? "";

  const [wordCode, setWordCode] = useState(urlCode);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<ErrorKey | null>(null);
  const [connectedState, setConnectedState] = useState<{
    elderName: string;
    language: Lang;
    familyName: string | null;
    contacts: FamilyContactView[];
  } | null>(null);

  useEffect(() => {
    if (urlCode) {
      setWordCode(urlCode);
    }
  }, [urlCode]);

  // Start waking a sleeping database now, so "Connect" is fast later.
  useEffect(() => {
    wakeDatabase();
  }, []);

  async function handleConnectSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = wordCode.trim();
    if (!trimmed) {
      setErrorKey("bad_code");
      return;
    }

    setSubmitting(true);
    setErrorKey(null);
    const res = await claimPairingCode(trimmed);

    if (!res.ok) {
      setSubmitting(false);
      if (res.code === "already_used") {
        setErrorKey("already_used");
      } else if (res.status === 410 || res.code === "expired") {
        setErrorKey("expired");
      } else if (res.status === 429 || res.code === "rate_limited") {
        setErrorKey("rate_limited");
      } else if (res.status === 503 || res.code === "not_configured") {
        setErrorKey("not_configured");
      } else {
        setErrorKey("bad_code");
      }
      return;
    }

    const meRes = await getMe();
    setSubmitting(false);

    const currentPrefs = loadPrefs();
    savePrefs({
      ...currentPrefs,
      onboarded: true,
      lang: res.data.language,
    });
    setConnectedState({
      ...res.data,
      familyName: meRes.ok ? meRes.data.familyName : null,
      contacts: meRes.ok ? (meRes.data.contacts ?? []) : [],
    });
  }

  return (
    <main className="min-h-screen bg-[#FFF8EE] px-4 py-6 text-[#1A1F36] sm:py-10">
      <div className="mx-auto max-w-lg space-y-5">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            aria-label="Back to BharatByte"
            className="inline-flex min-h-[56px] items-center gap-2 rounded-full border-2 border-[#2B3A8F]/20 bg-white px-4 py-2 text-[18px] font-bold text-[#2B3A8F] shadow-sm"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>BharatByte</span>
          </Link>
        </header>

        {connectedState ? (
          <motion.section
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6 rounded-3xl border-2 border-[#0E9F8E] bg-white p-7 text-center shadow-md"
          >
            <CheckCircle2
              className="mx-auto h-16 w-16 text-[#0E9F8E]"
              aria-hidden="true"
            />
            <h1 className="text-[28px] leading-snug font-extrabold text-[#2B3A8F]">
              {connectedState.familyName
                ? formatConnectedToFamily(
                    connectedState.language,
                    connectedState.familyName
                  )
                : MESSAGES.connectedToFamily[connectedState.language]}
            </h1>
            {connectedState.language !== "en" && (
              <p className="text-[18px] font-semibold text-[#475569]">
                {connectedState.familyName
                  ? formatConnectedToFamily("en", connectedState.familyName)
                  : MESSAGES.connectedToFamily.en}
              </p>
            )}

            {connectedState.contacts.length > 0 && (
              <ul className="space-y-3 text-left">
                {connectedState.contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="space-y-2 rounded-2xl border-2 border-[#2B3A8F]/20 bg-[#FFF8EE] p-4"
                  >
                    <p className="text-[20px] font-extrabold text-[#1A1F36]">
                      {contact.name}
                      {contact.relation ? ` (${contact.relation})` : ""}
                    </p>
                    <p className="text-[17px] font-bold text-[#2B3A8F]">
                      {formatPhoneForDisplay(contact.phone)}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <a
                        href={telHref(contact.phone)}
                        aria-label={`${MESSAGES.callBtn[connectedState.language]} ${contact.name}`}
                        className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-2xl bg-[#0E9F8E] px-4 py-3 text-[19px] font-extrabold text-[#062B27]"
                      >
                        <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span>{MESSAGES.callBtn[connectedState.language]}</span>
                      </a>
                      {contact.whatsapp && (
                        <a
                          href={waHref(contact.phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${MESSAGES.whatsappBtn[connectedState.language]} ${contact.name}`}
                          className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-2xl border-2 border-[#0E9F8E] bg-white px-4 py-3 text-[19px] font-extrabold text-[#065E53]"
                        >
                          <MessageCircle
                            className="h-5 w-5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {MESSAGES.whatsappBtn[connectedState.language]}
                          </span>
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/"
              aria-label="Open BharatByte"
              className="flex min-h-[64px] w-full items-center justify-center rounded-2xl bg-[#F28C28] px-6 py-4 text-[22px] font-extrabold text-[#1A1F36] shadow-md transition hover:bg-[#e17e1d]"
            >
              {OPEN_HOME_LABELS[connectedState.language]}
            </Link>
          </motion.section>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 rounded-3xl border-2 border-[#2B3A8F]/20 bg-white p-6 shadow-md sm:p-8"
          >
            <div className="flex items-start gap-3">
              <HeartHandshake
                className="mt-1 h-8 w-8 shrink-0 text-[#F28C28]"
                aria-hidden="true"
              />
              <h1 className="text-[24px] leading-snug font-extrabold text-[#2B3A8F]">
                Connect to your family / உங்கள் குடும்பத்துடன் இணையுங்கள் /
                अपने परिवार से जुड़ें
              </h1>
            </div>

            <form onSubmit={handleConnectSubmit} className="space-y-5">
              {urlCode ? (
                <div className="rounded-2xl border-2 border-[#0E9F8E]/40 bg-[#FFF8EE] p-5 text-center">
                  <p className="text-[16px] font-bold text-[#065E53]">
                    Code / குறியீடு / कोड
                  </p>
                  <p className="mt-1 text-[30px] font-extrabold tracking-wide text-[#2B3A8F]">
                    {wordCode}
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="connect-word-code"
                    className="mb-2 block text-[18px] font-extrabold text-[#1A1F36]"
                  >
                    Three words / மூன்று வார்த்தைகள் / तीन शब्द
                  </label>
                  <input
                    id="connect-word-code"
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={wordCode}
                    onChange={(e) => setWordCode(e.target.value)}
                    placeholder="river mango lamp"
                    className="min-h-[64px] w-full rounded-2xl border-2 border-[#2B3A8F]/30 bg-[#FFF8EE] px-4 text-center text-[24px] font-extrabold tracking-wide text-[#2B3A8F] placeholder:text-[#64748B] focus:border-[#2B3A8F] focus:outline-none"
                  />
                </div>
              )}

              {errorKey && (
                <div
                  role="alert"
                  className="space-y-1.5 rounded-2xl border-2 border-[#F28C28] bg-[#FFF8EE] p-4 text-[18px] font-bold text-[#1A1F36]"
                >
                  <p>{TRILINGUAL_ERRORS[errorKey].en}</p>
                  <p>{TRILINGUAL_ERRORS[errorKey].ta}</p>
                  <p>{TRILINGUAL_ERRORS[errorKey].hi}</p>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                aria-label="Connect"
                className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-2xl bg-[#F28C28] px-6 py-4 text-[22px] font-extrabold text-[#1A1F36] shadow-md transition hover:bg-[#e17e1d] disabled:opacity-60"
              >
                <Link2 className="h-6 w-6 shrink-0" aria-hidden="true" />
                <span>{submitting ? "..." : CONNECT_LABEL_TRILINGUAL}</span>
              </button>
              <SlowActionNotice busy={submitting} lang="all" />
            </form>
          </motion.section>
        )}
      </div>
    </main>
  );
}

export default function ConnectPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#FFF8EE] p-6 text-[22px] font-bold text-[#2B3A8F]">
          Loading...
        </main>
      }
    >
      <ConnectPageContent />
    </Suspense>
  );
}
