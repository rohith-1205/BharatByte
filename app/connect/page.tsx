/**
 * Elder pairing claim page (/connect).
 * Displays trilingual instructions before connecting (since the elder's language
 * is not yet known), claims ?code=... or typed 3-word codes via POST /api/pair/claim,
 * then switches to the elder's returned language with a big button to open BharatByte.
 * Wakes the database on load and reassures the elder if connecting takes > 1.5s.
 */
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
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
import { BharatByteMark } from "@/components/BharatByteMark";
import { SlowActionNotice } from "@/components/SlowActionNotice";
import { HeaderBand, IconTile } from "@/components/ui";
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
  const submittingRef = useRef(false);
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
    if (submittingRef.current) return;
    const trimmed = wordCode.trim();
    if (!trimmed) {
      setErrorKey("bad_code");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorKey(null);
    const res = await claimPairingCode(trimmed).finally(() => {
      submittingRef.current = false;
    });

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
    <main className="min-h-dvh bg-page text-ink">
      {/* Indigo band with a white back link; the card below sits on its lower edge */}
      <HeaderBand overlap maxWidth="max-w-[560px]">
        <Link
          href="/"
          aria-label="Back to BharatByte"
          className="inline-flex min-h-[60px] items-center gap-2 rounded-control pr-3 text-[20px] font-bold text-white transition-colors duration-150 ease-calm hover:bg-white/10"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <BharatByteMark variant="light" className="h-8 w-8 shrink-0" />
          <span className="font-display">BharatByte</span>
        </Link>
      </HeaderBand>

      <div className="relative z-10 mx-auto -mt-[32px] max-w-[560px] space-y-5 px-4 pb-10">

        {connectedState ? (
          <motion.section
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6 rounded-card border border-line border-l-4 border-l-success bg-surface p-6 text-center shadow-soft"
          >
            <CheckCircle2
              className="mx-auto h-16 w-16 text-success"
              aria-hidden="true"
            />
            <h1 className="font-display type-hero text-ink">
              {connectedState.familyName
                ? formatConnectedToFamily(
                    connectedState.language,
                    connectedState.familyName
                  )
                : MESSAGES.connectedToFamily[connectedState.language]}
            </h1>
            {connectedState.language !== "en" && (
              <p className="text-[20px] font-medium text-muted">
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
                    className="space-y-2 rounded-card border border-line bg-page p-4"
                  >
                    <p className="text-[20px] font-bold text-ink">
                      {contact.name}
                      {contact.relation ? ` (${contact.relation})` : ""}
                    </p>
                    <p className="text-[20px] tabular-nums text-muted">
                      {formatPhoneForDisplay(contact.phone)}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <a
                        href={telHref(contact.phone)}
                        aria-label={`${MESSAGES.callBtn[connectedState.language]} ${contact.name}`}
                        className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-success-strong bg-surface px-4 py-3 text-[20px] font-bold text-success-ink transition-colors duration-150 ease-calm hover:bg-success-soft"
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
                          className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 py-3 text-[20px] font-bold text-primary transition-colors duration-150 ease-calm hover:border-primary hover:bg-primary-soft"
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
              className="flex min-h-16 w-full items-center justify-center rounded-control border border-primary bg-primary px-6 py-4 text-[22px] font-bold text-white transition-colors duration-150 ease-calm hover:bg-primary-hover"
            >
              {OPEN_HOME_LABELS[connectedState.language]}
            </Link>
          </motion.section>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 rounded-card border border-line border-l-4 border-l-success bg-surface p-6 shadow-soft sm:p-8"
          >
            {/* Teal = family */}
            <div className="flex flex-col items-start gap-3 sm:flex-row">
              <IconTile icon={HeartHandshake} tone="family" />
              <h1 className="font-display type-section text-ink">
                Connect to your family / உங்கள் குடும்பத்துடன் இணையுங்கள் /
                अपने परिवार से जुड़ें
              </h1>
            </div>

            <form onSubmit={handleConnectSubmit} className="space-y-5">
              {urlCode ? (
                <div className="rounded-card border border-line bg-page p-5 text-center">
                  <p className="text-[18px] font-bold text-muted">
                    Code / குறியீடு / कोड
                  </p>
                  <p className="mt-1 text-[28px] font-bold text-primary">
                    {wordCode}
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="connect-word-code"
                    className="mb-2 block text-[20px] font-bold text-ink"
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
                    className="min-h-16 w-full rounded-control border border-line bg-surface px-4 text-center text-[24px] font-bold text-ink placeholder:text-muted hover:border-muted"
                  />
                </div>
              )}

              {errorKey && (
                <div
                  role="alert"
                  className="space-y-2 rounded-control border border-warning/30 bg-warning-soft p-4 text-[20px] font-bold text-warning-ink"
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
                className="flex min-h-16 w-full items-center justify-center gap-3 rounded-control border border-success-strong bg-success-strong px-6 py-4 text-[22px] font-bold text-white transition-colors duration-150 ease-calm hover:bg-success-ink disabled:cursor-not-allowed disabled:opacity-50"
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
        <main className="min-h-dvh bg-page p-6 text-[22px] font-bold text-primary">
          Loading...
        </main>
      }
    >
      <ConnectPageContent />
    </Suspense>
  );
}
