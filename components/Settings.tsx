/**
 * Settings drawer/modal opened via the header gear icon.
 * Lets users change language, edit family contact & consent, turn on larger text
 * and Pilot mode (with a link to /pilot), and see which voice is in use.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  ClipboardList,
  Globe,
  Link2,
  Phone,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import type { FamilyContactView } from "@/lib/contracts/contacts";
import { MESSAGES } from "@/lib/messages";
import { formatPhoneForDisplay } from "@/lib/phone";
import { savePrefs, type UserPrefs } from "@/lib/prefs";
import type { Lang } from "@/lib/types";

interface SettingsProps {
  isOpen: boolean;
  prefs: UserPrefs;
  sarvamConnected: boolean;
  paired?: boolean;
  contacts?: readonly FamilyContactView[];
  onSave: (next: UserPrefs) => void;
  onClose: () => void;
}

const LANG_OPTIONS: Array<{ code: Lang; label: string }> = [
  { code: "ta", label: "தமிழ்" },
  { code: "hi", label: "हिंदी" },
  { code: "en", label: "English" },
];

function sanitizePrefs(next: UserPrefs): UserPrefs {
  return {
    ...next,
    onboarded: true,
    contactName: next.contactName.trim(),
    contactPhone: next.contactPhone.trim(),
  };
}

export function Settings({
  isOpen,
  prefs,
  sarvamConnected,
  paired = false,
  contacts = [],
  onSave,
  onClose,
}: SettingsProps) {
  const [draft, setDraft] = useState<UserPrefs>(prefs);

  useEffect(() => {
    if (isOpen) {
      setDraft(prefs);
    }
  }, [isOpen, prefs]);

  if (!isOpen) return null;

  function updateSetting(updater: (prev: UserPrefs) => UserPrefs) {
    const next = updater(draft);
    setDraft(next);
    const cleaned = sanitizePrefs(next);
    savePrefs(cleaned);
    onSave(cleaned);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = sanitizePrefs(draft);
    savePrefs(cleaned);
    onSave(cleaned);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="BharatByte Settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1F36]/60 p-4"
    >
      <form
        onSubmit={handleSave}
        className="max-h-[92vh] w-full max-w-xl space-y-5 overflow-y-auto rounded-3xl border-4 border-indigo bg-white p-6 text-[#1A1F36] shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SettingsIcon className="h-7 w-7 text-indigo" aria-hidden="true" />
            <h2 className="text-[24px] font-extrabold text-indigo">Settings</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex min-h-[56px] items-center gap-1 rounded-2xl border-2 border-indigo/25 bg-cream px-4 py-2 text-[18px] font-bold text-[#1A1F36]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>

        {/* Language selector */}
        <div>
          <p className="mb-2 text-[18px] font-bold">Language</p>
          <div className="grid grid-cols-3 gap-2">
            {LANG_OPTIONS.map((opt) => {
              const active = draft.lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => updateSetting((p) => ({ ...p, lang: opt.code }))}
                  aria-pressed={active}
                  className={`inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2 text-[18px] font-bold ${
                    active
                      ? "border-indigo bg-indigo text-white"
                      : "border-indigo/25 bg-cream text-[#1A1F36]"
                  }`}
                >
                  <Globe className="h-5 w-5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Family contact & consent (managed by family on paired phones; manual on unpaired phones) */}
        {paired ? (
          <div className="space-y-3 rounded-2xl border-2 border-teal/30 bg-cream p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[18px] font-extrabold text-indigo">
                {MESSAGES.myFamilyTitle[draft.lang]}
              </p>
              <span className="rounded-full bg-teal/15 px-3 py-0.5 text-[14px] font-extrabold text-[#065E53]">
                {MESSAGES.familyManagesContactsNote[draft.lang]}
              </span>
            </div>

            {contacts.length === 0 ? (
              <p className="text-[17px] font-medium text-[#3B4256]">
                {MESSAGES.noFamilyContactsYet[draft.lang]}
              </p>
            ) : (
              <ul className="space-y-2">
                {contacts.map((contact) => (
                  <li
                    key={contact.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-indigo/15 bg-white px-3.5 py-2.5"
                  >
                    <div>
                      <p className="text-[18px] font-extrabold text-[#1A1F36]">
                        {contact.name}
                        {contact.relation ? ` (${contact.relation})` : ""}
                      </p>
                      <p className="flex items-center gap-1.5 text-[16px] font-bold text-indigo">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        <span>{formatPhoneForDisplay(contact.phone)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-2xl border-2 border-indigo/15 bg-cream p-4">
            <p className="text-[18px] font-extrabold text-indigo">
              Family WhatsApp Contact
            </p>

            <div>
              <label
                htmlFor="settings-contact-name"
                className="mb-1 block text-[18px] font-bold"
              >
                Name
              </label>
              <input
                id="settings-contact-name"
                type="text"
                value={draft.contactName}
                onChange={(e) =>
                  updateSetting((p) => ({ ...p, contactName: e.target.value }))
                }
                className="min-h-[56px] w-full rounded-2xl border-2 border-indigo/25 bg-white px-4 text-[18px]"
              />
            </div>

            <div>
              <label
                htmlFor="settings-contact-phone"
                className="mb-1 block text-[18px] font-bold"
              >
                WhatsApp number
              </label>
              <input
                id="settings-contact-phone"
                type="tel"
                value={draft.contactPhone}
                onChange={(e) =>
                  updateSetting((p) => ({ ...p, contactPhone: e.target.value }))
                }
                placeholder="e.g. 919876543210"
                className="min-h-[56px] w-full rounded-2xl border-2 border-indigo/25 bg-white px-4 text-[18px]"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 text-[18px] font-medium">
              <input
                type="checkbox"
                checked={draft.contactConsent}
                onChange={(e) =>
                  updateSetting((p) => ({
                    ...p,
                    contactConsent: e.target.checked,
                  }))
                }
                className="mt-1 h-6 w-6 shrink-0 accent-indigo"
              />
              <span>
                I agree that BharatByte can prepare a message to this person when
                I ask for help.
              </span>
            </label>
          </div>
        )}

        {/* Larger text accessibility toggle (1.25x scale) */}
        <label className="type-body flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 border-indigo/20 bg-cream px-4 py-3 font-bold">
          <span>Larger text (1.25x scale)</span>
          <input
            type="checkbox"
            aria-label="Larger text"
            checked={draft.largerText}
            onChange={(e) =>
              updateSetting((p) => ({ ...p, largerText: e.target.checked }))
            }
            className="h-6 w-6 shrink-0 accent-indigo"
          />
        </label>

        {/* Pilot test mode toggle + link to /pilot */}
        <div className="space-y-2 rounded-2xl border-2 border-indigo/20 bg-cream p-4">
          <label className="flex min-h-[56px] cursor-pointer items-center justify-between gap-3 text-[18px] font-bold">
            <span>Pilot mode</span>
            <input
              type="checkbox"
              checked={draft.pilotMode}
              onChange={(e) =>
                updateSetting((p) => ({ ...p, pilotMode: e.target.checked }))
              }
              className="h-6 w-6 shrink-0 accent-indigo"
            />
          </label>

          <Link
            href="/pilot"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-indigo bg-white px-4 py-2 text-[18px] font-bold text-indigo"
          >
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            <span>Open pilot results</span>
          </Link>
        </div>

        {/* Elder & family pairing entry points */}
        <div className="space-y-2 rounded-2xl border-2 border-teal/30 bg-cream p-4">
          {!paired && (
            <p className="text-[16px] font-semibold text-[#3B4256]">
              {MESSAGES.connectHelpUnpaired[draft.lang]}
            </p>
          )}
          <Link
            href="/connect"
            className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-teal px-4 py-2 text-[18px] font-extrabold text-[#062B27]"
          >
            <Link2 className="h-5 w-5" aria-hidden="true" />
            <span>Connect to family</span>
          </Link>

          <div className="text-center">
            <Link
              href="/family"
              className="inline-flex min-h-[44px] items-center justify-center px-3 py-1 text-[16px] font-bold text-indigo underline underline-offset-4"
            >
              I&apos;m a family member
            </Link>
          </div>
        </div>

        {/* Which voice BharatByte is using right now */}
        <p
          role="status"
          className="rounded-2xl border border-indigo/20 bg-cream px-4 py-3 text-[18px] font-semibold text-indigo"
        >
          {sarvamConnected ? "Voice: Sarvam" : "Voice: browser"}
        </p>

        <button
          type="submit"
          className="inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-saffron px-5 py-3 text-[18px] font-extrabold text-[#1A1F36] shadow"
        >
          <Check className="h-6 w-6" aria-hidden="true" />
          <span>Save Settings</span>
        </button>
      </form>
    </div>
  );
}
