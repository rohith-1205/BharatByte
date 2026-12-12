/**
 * Safe browser localStorage preferences helper for BharatByte.
 * Stores only language, optional family contact, consent flag, onboarding state,
 * larger-text and pilot test mode—never transcripts, addresses, OTPs, or PINs.
 */
import type { Lang } from "@/lib/types";

const PREFS_KEY = "bharatbyte_prefs_v1";

export interface UserPrefs {
  onboarded: boolean;
  lang: Lang;
  contactName: string;
  contactPhone: string;
  contactConsent: boolean;
  pilotMode: boolean;
  largerText: boolean;
  proofMode?: boolean;
  voiceGuidance?: boolean;
}

export const DEFAULT_PREFS: UserPrefs = {
  onboarded: false,
  lang: "en",
  contactName: "",
  contactPhone: "",
  contactConsent: false,
  pilotMode: false,
  largerText: false,
  proofMode: false,
  voiceGuidance: false,
};

/**
 * Strips non-digit characters from a phone number for wa.me links.
 */
export function normalizeWhatsAppPhone(rawPhone: string): string {
  return rawPhone.replace(/\D/g, "");
}

/**
 * Loads user preferences safely from localStorage inside try/catch.
 */
export function loadPrefs(): UserPrefs {
  if (typeof window === "undefined") return DEFAULT_PREFS;

  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<UserPrefs>;

    return {
      onboarded: Boolean(parsed.onboarded),
      lang:
        parsed.lang === "ta" || parsed.lang === "hi" ? parsed.lang : "en",
      contactName:
        typeof parsed.contactName === "string" ? parsed.contactName : "",
      contactPhone:
        typeof parsed.contactPhone === "string" ? parsed.contactPhone : "",
      contactConsent: Boolean(parsed.contactConsent),
      pilotMode: Boolean(parsed.pilotMode),
      largerText: Boolean(parsed.largerText),
      proofMode: Boolean(parsed.proofMode),
      voiceGuidance: Boolean(parsed.voiceGuidance),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/**
 * Saves user preferences safely to localStorage inside try/catch.
 */
export function savePrefs(prefs: UserPrefs): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore private-browsing or quota errors cleanly.
  }
}
