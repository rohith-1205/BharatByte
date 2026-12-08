/**
 * Safe localStorage persistence for the elder's active guide and step index.
 * Used when returning from Android's Share Target (/screen?shared=1) so BharatByte
 * remembers which guide and step were active (expiring after 30 minutes).
 */
import type { Lang } from "@/lib/types";

const ACTIVE_GUIDE_KEY = "bharatbyte_active_guide_v1";

export const ACTIVE_GUIDE_MAX_AGE_MS = 30 * 60 * 1000;

export interface ActiveGuideState {
  guideId: string;
  stepIndex: number;
  lang: Lang;
  savedAt: number;
}

/** Saves the active guide and step safely inside try/catch. */
export function saveActiveGuide(
  state: Omit<ActiveGuideState, "savedAt"> & { savedAt?: number }
): void {
  if (typeof window === "undefined") return;

  try {
    const payload: ActiveGuideState = {
      guideId: state.guideId,
      stepIndex: Math.max(0, Math.floor(state.stepIndex)),
      lang: state.lang,
      savedAt: state.savedAt ?? Date.now(),
    };
    window.localStorage.setItem(ACTIVE_GUIDE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore private-browsing or quota errors safely.
  }
}

/**
 * Loads the saved active guide if present and no older than 30 minutes.
 * Returns null if missing, malformed, unreadable, or expired.
 */
export function loadActiveGuide(
  now: number = Date.now()
): ActiveGuideState | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(ACTIVE_GUIDE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<ActiveGuideState>;
    if (
      typeof parsed.guideId !== "string" ||
      parsed.guideId.trim().length === 0 ||
      typeof parsed.stepIndex !== "number" ||
      !Number.isInteger(parsed.stepIndex) ||
      parsed.stepIndex < 0 ||
      (parsed.lang !== "en" && parsed.lang !== "ta" && parsed.lang !== "hi") ||
      typeof parsed.savedAt !== "number" ||
      !Number.isFinite(parsed.savedAt)
    ) {
      return null;
    }

    if (now - parsed.savedAt > ACTIVE_GUIDE_MAX_AGE_MS) {
      clearActiveGuide();
      return null;
    }

    return {
      guideId: parsed.guideId,
      stepIndex: parsed.stepIndex,
      lang: parsed.lang,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

/** Clears the persisted active guide when a task completes or resets. */
export function clearActiveGuide(): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(ACTIVE_GUIDE_KEY);
  } catch {
    // Ignore localStorage access errors safely.
  }
}
