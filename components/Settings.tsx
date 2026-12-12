/**
 * Settings sheet opened from the bottom navigation. Lets the elder change language,
 * family contact & consent (or see the family's contacts when connected), larger text
 * and Pilot mode; links to /connect, /family, the practice screens and the
 * "About BharatByte" page (shown inside this sheet). Shows the 1930 helpline line.
 */
"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Info,
  Languages,
  Link2,
  Phone,
  ShieldAlert,
  Type,
  Users,
} from "lucide-react";
import { AboutBharatByte, HelplineLine } from "@/components/AboutBharatByte";
import { Button, Card, IconTile, SectionTitle, Sheet, Tabs } from "@/components/ui";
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

const LANG_OPTIONS: Array<{ value: Lang; label: string }> = [
  { value: "ta", label: "தமிழ்" },
  { value: "hi", label: "हिंदी" },
  { value: "en", label: "English" },
];

// Shared look for the plain text inputs in this sheet.
const INPUT_CLASS =
  "min-h-[60px] w-full rounded-control border border-line bg-surface px-4 text-[calc(20px*var(--text-scale))] " +
  "text-ink hover:border-muted disabled:opacity-50";

// One quiet group of settings: a soft panel with a hairline border.
// Each section is a white card; its tone (left border + icon tile) says what it is about.
const GROUP_CLASS = "space-y-4";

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
  const [showAbout, setShowAbout] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(prefs);
    }
  }, [isOpen, prefs]);

  if (!isOpen) return null;

  const lang = draft.lang;

  // Every change is saved at once so nothing is lost if the sheet is closed.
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
    <Sheet
      title={showAbout ? MESSAGES.aboutTitle[lang] : MESSAGES.settingsTitle[lang]}
      ariaLabel="BharatByte Settings"
      closeLabel={MESSAGES.closeBtn[lang]}
      closeAriaLabel="Close settings"
      onClose={onClose}
    >
      {showAbout ? (
        <div className="space-y-4">
          <Button variant="ghost" icon={ArrowLeft} onClick={() => setShowAbout(false)}>
            {MESSAGES.settingsBackBtn[lang]}
          </Button>
          <AboutBharatByte lang={lang} />
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6 text-ink">
          {/* Language */}
          <Card tone="guide" padding="sm" className="space-y-3">
            <SectionTitle icon={Languages} tone="guide" as="p">
              {MESSAGES.settingsLanguage[lang]}
            </SectionTitle>
            <Tabs
              options={LANG_OPTIONS}
              value={draft.lang}
              onChange={(code) => updateSetting((p) => ({ ...p, lang: code }))}
              groupLabel={MESSAGES.settingsLanguage[lang]}
              size="elder"
            />
          </Card>

          {/* Family contacts: managed by the family when connected, typed in by hand otherwise */}
          {paired ? (
            <Card tone="family" padding="sm" className={GROUP_CLASS}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SectionTitle icon={Users} tone="family" as="p">
                  {MESSAGES.myFamilyTitle[lang]}
                </SectionTitle>
                <span className="inline-block rounded-control border border-success/30 bg-success-soft px-3 py-1 text-[18px] font-bold text-success-ink">
                  {MESSAGES.familyManagesContactsNote[lang]}
                </span>
              </div>

              {contacts.length === 0 ? (
                <p className="type-body text-muted">{MESSAGES.noFamilyContactsYet[lang]}</p>
              ) : (
                <ul className="space-y-2">
                  {contacts.map((contact) => (
                    <li
                      key={contact.id}
                      className="rounded-control border border-line bg-page px-4 py-3"
                    >
                      <p className="type-body font-bold">
                        {contact.name}
                        {contact.relation ? ` (${contact.relation})` : ""}
                      </p>
                      <p className="flex items-center gap-2 text-[20px] text-muted">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                        <span className="tabular-nums">{formatPhoneForDisplay(contact.phone)}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ) : (
            <Card tone="family" padding="sm" className={GROUP_CLASS}>
              <SectionTitle icon={Users} tone="family" as="p">
                {MESSAGES.settingsContactTitle[lang]}
              </SectionTitle>

              <div className="space-y-1">
                <label htmlFor="settings-contact-name" className="block text-[20px] font-bold">
                  {MESSAGES.settingsContactName[lang]}
                </label>
                <input
                  id="settings-contact-name"
                  type="text"
                  value={draft.contactName}
                  onChange={(e) => updateSetting((p) => ({ ...p, contactName: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="settings-contact-phone" className="block text-[20px] font-bold">
                  {MESSAGES.settingsContactPhone[lang]}
                </label>
                <input
                  id="settings-contact-phone"
                  type="tel"
                  value={draft.contactPhone}
                  onChange={(e) => updateSetting((p) => ({ ...p, contactPhone: e.target.value }))}
                  placeholder="919876543210"
                  className={INPUT_CLASS}
                />
              </div>

              <label className="type-body flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={draft.contactConsent}
                  onChange={(e) => updateSetting((p) => ({ ...p, contactConsent: e.target.checked }))}
                  className="mt-1 h-6 w-6 shrink-0 accent-primary"
                />
                <span>{MESSAGES.settingsContactConsent[lang]}</span>
              </label>
            </Card>
          )}

          {/* Larger text (1.25x) and Pilot mode */}
          <Card tone="guide" padding="sm" className={GROUP_CLASS}>
            <SectionTitle icon={Type} tone="guide" as="p">
              {MESSAGES.settingsDisplayTitle[lang]}
            </SectionTitle>
            <label className="type-body flex min-h-[60px] cursor-pointer items-center justify-between gap-3 font-bold">
              <span>{MESSAGES.settingsLargerText[lang]}</span>
              <input
                type="checkbox"
                aria-label="Larger text"
                checked={draft.largerText}
                onChange={(e) => updateSetting((p) => ({ ...p, largerText: e.target.checked }))}
                className="h-6 w-6 shrink-0 accent-primary"
              />
            </label>
            <label className="type-body flex min-h-[60px] cursor-pointer items-center justify-between gap-3 border-t border-line pt-3 font-bold">
              <span>{MESSAGES.settingsPilotMode[lang]}</span>
              <input
                type="checkbox"
                aria-label="Pilot mode"
                checked={draft.pilotMode}
                onChange={(e) => updateSetting((p) => ({ ...p, pilotMode: e.target.checked }))}
                className="h-6 w-6 shrink-0 accent-primary"
              />
            </label>
            <label className="type-body flex min-h-[60px] cursor-pointer items-center justify-between gap-3 border-t border-line pt-3 font-bold">
              <span>{MESSAGES.settingsProofMode[lang]}</span>
              <input
                type="checkbox"
                aria-label="Proof mode"
                checked={Boolean(draft.proofMode)}
                onChange={(e) => updateSetting((p) => ({ ...p, proofMode: e.target.checked }))}
                className="h-6 w-6 shrink-0 accent-primary"
              />
            </label>
            <label className="type-body flex min-h-[60px] cursor-pointer items-center justify-between gap-3 border-t border-line pt-3 font-bold">
              <span>{MESSAGES.settingsVoiceGuidance[lang]}</span>
              <input
                type="checkbox"
                aria-label="Voice guidance"
                checked={Boolean(draft.voiceGuidance)}
                onChange={(e) =>
                  updateSetting((p) => ({ ...p, voiceGuidance: e.target.checked }))
                }
                className="h-6 w-6 shrink-0 accent-primary"
              />
            </label>
            <Button href="/pilot" variant="secondary" size="elder" icon={ClipboardList} fullWidth>
              {MESSAGES.settingsPilotResults[lang]}
            </Button>
          </Card>

          {/* Connecting this phone to the family */}
          <Card tone="family" padding="sm" className={GROUP_CLASS}>
            <SectionTitle icon={Link2} tone="family" as="p">
              {MESSAGES.settingsConnectTitle[lang]}
            </SectionTitle>
            {!paired && <p className="type-body text-muted">{MESSAGES.connectHelpUnpaired[lang]}</p>}
            <Button href="/connect" variant="family" size="elder" icon={Link2} fullWidth>
              {MESSAGES.settingsConnectLink[lang]}
            </Button>
            <Button href="/family" variant="ghost" icon={Users} fullWidth>
              {MESSAGES.settingsFamilyMemberLink[lang]}
            </Button>
          </Card>

          {/* More: About page, practice screens, helpline */}
          <Card tone="guide" padding="sm" className={GROUP_CLASS}>
            <SectionTitle icon={Info} tone="guide" as="p">
              {MESSAGES.moreSectionTitle[lang]}
            </SectionTitle>
            <Button variant="secondary" size="elder" icon={Info} fullWidth onClick={() => setShowAbout(true)}>
              {MESSAGES.aboutOpenBtn[lang]}
            </Button>
            <Button href="/how-it-works" variant="ghost" icon={ArrowRight} fullWidth>
              {MESSAGES.howItWorksBtn[lang]}
            </Button>
            <Button href="/practice" variant="ghost" icon={ArrowRight} fullWidth>
              {MESSAGES.practiceLink[lang]}
            </Button>
            {/* Scam helpline: red = safety */}
            <div className="flex items-start gap-3 rounded-control border border-danger/25 bg-danger/5 p-3">
              <IconTile icon={ShieldAlert} tone="safety" />
              <HelplineLine lang={lang} />
            </div>
          </Card>

          {/* Which voice BharatByte is using right now */}
          <p role="status" className="text-[20px] text-muted">
            {sarvamConnected ? MESSAGES.settingsVoiceSarvam[lang] : MESSAGES.settingsVoiceBrowser[lang]}
          </p>

          <Button type="submit" variant="primary" size="elder" icon={Check} fullWidth>
            {MESSAGES.settingsSave[lang]}
          </Button>
        </form>
      )}
    </Sheet>
  );
}
