/**
 * Elder phone number control on each parent card in /family.
 * Saves the parent's E.164 phone number to the server (requiring explicit consent),
 * offers one-tap "Save to account" migration for any legacy localStorage number,
 * and shows big "Call <name>" (tel:) and "WhatsApp" (wa.me) links once saved.
 */
"use client";

import { useEffect, useState } from "react";
import { Check, MessageCircle, Phone, Save, Trash2 } from "lucide-react";
import {
  updateElderPhone,
  type FamilyElderSummary,
} from "@/lib/familyClient";
import { formatPhoneForDisplay, normalizeIndianPhone, telHref, waHref } from "@/lib/phone";

interface ElderPhoneControlProps {
  elder: FamilyElderSummary;
  legacyLocalPhone: string | null;
  onUpdated: (elderId: string, phone: string | null, phoneConsentAt: string | null) => void;
  onLegacyCleared: (elderId: string) => void;
}

export function ElderPhoneControl({
  elder,
  legacyLocalPhone,
  onUpdated,
  onLegacyCleared,
}: ElderPhoneControlProps) {
  const [phoneInput, setPhoneInput] = useState(elder.phone ?? "");
  const [consentChecked, setConsentChecked] = useState(Boolean(elder.phone));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setPhoneInput(elder.phone ?? "");
    setConsentChecked(Boolean(elder.phone));
  }, [elder.phone]);

  async function saveNumber(rawValue: string | null, consent: boolean) {
    setErrorMsg(null);
    setSavedNotice(false);

    if (rawValue !== null && rawValue.trim().length > 0) {
      const normalized = normalizeIndianPhone(rawValue);
      if (!normalized) {
        setErrorMsg("Please enter a valid 10-digit mobile number.");
        return;
      }
      if (!consent) {
        setErrorMsg(
          `Please confirm ${elder.displayName} agreed to share their number.`
        );
        return;
      }
      setSaving(true);
      const res = await updateElderPhone(elder.id, {
        phone: normalized,
        phoneConsent: true,
      });
      setSaving(false);
      if (!res.ok) {
        setErrorMsg(res.message);
        return;
      }
      onUpdated(elder.id, res.data.phone, res.data.phoneConsentAt);
      if (legacyLocalPhone) onLegacyCleared(elder.id);
      setSavedNotice(true);
      return;
    }

    setSaving(true);
    const res = await updateElderPhone(elder.id, {
      phone: null,
      phoneConsent: false,
    });
    setSaving(false);
    if (!res.ok) {
      setErrorMsg(res.message);
      return;
    }
    onUpdated(elder.id, null, null);
    setPhoneInput("");
    setConsentChecked(false);
  }

  return (
    <div className="space-y-3 rounded-control border border-primary/15 bg-page/70 p-4">
      {legacyLocalPhone && !elder.phone && (
        <div className="space-y-2 rounded-control border border-line bg-surface p-3">
          <p className="text-[16px] font-bold text-ink">
            Found number saved only in this browser:{" "}
            <span className="text-primary">
              {formatPhoneForDisplay(legacyLocalPhone)}
            </span>
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveNumber(legacyLocalPhone, true)}
            aria-label={`Save ${elder.displayName}'s number to account`}
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-control bg-primary px-4 py-2 text-[17px] font-bold text-white hover:bg-primary-hover"
          >
            <Save className="h-5 w-5" aria-hidden="true" />
            <span>Save to account</span>
          </button>
        </div>
      )}

      <div className="space-y-2">
        <label
          htmlFor={`phone-${elder.id}`}
          className="flex items-center gap-2 text-[16px] font-bold text-primary"
        >
          <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{elder.displayName}&apos;s phone number</span>
        </label>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id={`phone-${elder.id}`}
            type="tel"
            inputMode="tel"
            value={phoneInput}
            onChange={(e) => {
              setPhoneInput(e.target.value);
              setErrorMsg(null);
              setSavedNotice(false);
            }}
            placeholder="e.g. +91 98765 43210"
            className="min-h-[56px] flex-1 rounded-control border border-primary/20 bg-surface px-3.5 text-[18px] font-medium text-ink focus:border-primary focus:outline-none"
          />

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveNumber(phoneInput, consentChecked)}
            aria-label={`Save ${elder.displayName}'s phone`}
            className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-control bg-primary px-5 py-2 text-[17px] font-bold text-white disabled:opacity-60"
          >
            <Check className="h-5 w-5" aria-hidden="true" />
            <span>{saving ? "Saving..." : "Save number"}</span>
          </button>
        </div>

        <label className="flex min-h-[48px] cursor-pointer items-start gap-2.5 pt-1 text-[16px] font-medium text-ink">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => {
              setConsentChecked(e.target.checked);
              setErrorMsg(null);
            }}
            className="mt-1 h-5 w-5 shrink-0 accent-primary"
          />
          <span>
            {elder.displayName} agreed to share her number with the family
          </span>
        </label>

        {errorMsg && (
          <p
            role="alert"
            className="rounded-control border border-warning/30 bg-surface px-3 py-2 text-[15px] font-bold text-warning-ink"
          >
            {errorMsg}
          </p>
        )}

        {savedNotice && (
          <p className="text-[15px] font-bold text-success-ink">
            Number saved to your family account.
          </p>
        )}
      </div>

      {elder.phone && (
        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap">
          <a
            href={telHref(elder.phone)}
            aria-label={`Call ${elder.displayName}`}
            className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-control bg-primary px-5 py-2.5 text-[18px] font-bold text-white shadow-soft hover:bg-primary-hover"
          >
            <Phone className="h-5 w-5" aria-hidden="true" />
            <span>Call {elder.displayName}</span>
          </a>

          <a
            href={waHref(elder.phone)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp ${elder.displayName}`}
            className="inline-flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-control border border-success bg-surface px-5 py-2.5 text-[18px] font-bold text-success-ink shadow-soft"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            disabled={saving}
            onClick={() => void saveNumber(null, false)}
            aria-label={`Remove ${elder.displayName}'s number`}
            className="inline-flex min-h-[56px] items-center justify-center gap-1.5 rounded-control border border-line bg-surface px-4 py-2 text-[16px] font-bold text-muted"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      )}
    </div>
  );
}
