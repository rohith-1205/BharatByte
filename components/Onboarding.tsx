/**
 * First-visit Onboarding modal.
 * Lets the elder choose தமிழ், हिंदी, or English, optionally enter a family
 * contact with explicit consent, and saves preferences in localStorage inside try/catch.
 */
"use client";

import { useState } from "react";
import { CheckCircle2, Globe } from "lucide-react";
import { savePrefs, type UserPrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

interface OnboardingProps {
  initialPrefs: UserPrefs;
  onComplete: (prefs: UserPrefs) => void;
}

const ONBOARDING_LANGS: Array<{ code: Lang; label: string }> = [
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिंदी" },
  { code: "en", label: "English" },
];

export function Onboarding({ initialPrefs, onComplete }: OnboardingProps) {
  const [lang, setLang] = useState<Lang>(initialPrefs.lang);
  const [largerText, setLargerText] = useState<boolean>(
    initialPrefs.largerText
  );
  const [contactName, setContactName] = useState(initialPrefs.contactName);
  const [contactPhone, setContactPhone] = useState(initialPrefs.contactPhone);
  const [contactConsent, setContactConsent] = useState(
    initialPrefs.contactConsent
  );

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const updated: UserPrefs = {
      ...initialPrefs,
      onboarded: true,
      lang,
      largerText,
      contactName: contactName.trim(),
      contactPhone: contactPhone.trim(),
      contactConsent,
    };
    savePrefs(updated);
    onComplete(updated);
  }

  function handleSkip() {
    const updated: UserPrefs = {
      ...initialPrefs,
      onboarded: true,
      lang,
      largerText,
    };
    savePrefs(updated);
    onComplete(updated);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to BharatByte setup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bb-welcome-dialog max-h-[92dvh] overscroll-contain w-full max-w-xl space-y-5 overflow-y-auto rounded-card border border-line bg-page p-6 text-ink shadow-soft"
      >
        <div>
          <h2 className="font-display text-[28px] font-bold text-primary">
            Set up BharatByte
          </h2>
          <p className="mt-1 text-[20px] font-medium text-ink/85">
            Choose your preferred language to start.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ONBOARDING_LANGS.map((opt) => {
            const active = lang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLang(opt.code)}
                aria-pressed={active}
                className={`inline-flex min-h-[64px] items-center justify-center gap-2 rounded-control border px-4 py-3 text-[20px] font-bold transition-colors ${
                  active
                    ? "border-primary bg-primary text-white shadow-soft"
                    : "border-primary/30 bg-white text-ink"
                }`}
              >
                <Globe className="h-6 w-6" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <label className="flex min-h-[60px] cursor-pointer items-center justify-between gap-3 rounded-control border border-primary/15 bg-surface px-4 py-3 text-[20px] font-bold">
          <span>Larger text (1.25x scale)</span>
          <input
            type="checkbox"
            aria-label="Larger text"
            checked={largerText}
            onChange={(e) => setLargerText(e.target.checked)}
            className="h-6 w-6 shrink-0 accent-primary"
          />
        </label>

        <div className="space-y-3 rounded-control border border-primary/15 bg-surface p-4">
          <p className="text-[20px] font-bold text-primary">
            Optional: Family contact for WhatsApp help
          </p>

          <div>
            <label
              htmlFor="onboarding-contact-name"
              className="mb-1 block text-[20px] font-bold"
            >
              Family member name
            </label>
            <input
              id="onboarding-contact-name"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="e.g. Meena (daughter)"
              className="min-h-[60px] w-full rounded-control border border-primary/25 bg-page px-4 text-[20px]"
            />
          </div>

          <div>
            <label
              htmlFor="onboarding-contact-phone"
              className="mb-1 block text-[20px] font-bold"
            >
              WhatsApp number (with country code)
            </label>
            <input
              id="onboarding-contact-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="e.g. 919876543210"
              className="min-h-[60px] w-full rounded-control border border-primary/25 bg-page px-4 text-[20px]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 pt-1 text-[20px] font-medium">
            <input
              type="checkbox"
              checked={contactConsent}
              onChange={(e) => setContactConsent(e.target.checked)}
              className="mt-1 h-6 w-6 shrink-0 accent-primary"
            />
            <span>
              I agree that BharatByte can prepare a message to this person when
              I ask for help.
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleSkip}
            className="inline-flex min-h-[60px] w-full items-center justify-center rounded-control border border-primary/25 bg-surface px-5 py-3 text-[20px] font-bold text-primary"
          >
            Skip for now
          </button>

          <button
            type="submit"
            className="inline-flex min-h-[60px] w-full items-center justify-center gap-2 rounded-control bg-primary px-6 py-3 text-[20px] font-bold text-white shadow-soft hover:bg-primary-hover"
          >
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <span>Start BharatByte</span>
          </button>
        </div>
      </form>
    </div>
  );
}
