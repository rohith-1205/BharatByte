/**
 * Browser preference storage helper.
 * Stores only UI preferences (language, speech rate, voice toggle) wrapped in try/catch.
 * Never stores addresses, transcripts, OTPs, or PINs.
 */
import type { UserPreferences } from "./types";

const PREFS_STORAGE_KEY = "bharatbyte_prefs_v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: "en",
  speechRate: 0.9,
  voiceEnabled: true,
};

/**
 * Safely reads user preferences from localStorage, falling back to defaults.
 */
export function loadPreferences(): UserPreferences {
  if (typeof window === "undefined") {
    return DEFAULT_PREFERENCES;
  }

  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      language:
        parsed.language === "ta" || parsed.language === "hi"
          ? parsed.language
          : "en",
      speechRate:
        typeof parsed.speechRate === "number" &&
        parsed.speechRate >= 0.6 &&
        parsed.speechRate <= 1.3
          ? parsed.speechRate
          : DEFAULT_PREFERENCES.speechRate,
      voiceEnabled:
        typeof parsed.voiceEnabled === "boolean"
          ? parsed.voiceEnabled
          : DEFAULT_PREFERENCES.voiceEnabled,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/**
 * Safely saves user preferences to localStorage inside a try/catch block.
 */
export function savePreferences(prefs: UserPreferences): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly.
  }
}
