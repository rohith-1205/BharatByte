/**
 * Safe localStorage offline cache for an elder's family-authored guides so
 * already-synced tasks remain usable even when the phone is offline.
 */
import { z } from "zod";
import { GuideSchema, type GuideV2 } from "@/lib/contracts/guide";

const ELDER_GUIDES_CACHE_KEY = "bharatbyte_elder_family_guides_v1";
const GuideArraySchema = z.array(GuideSchema);

/** Reads cached family guides safely inside try/catch. */
export function loadCachedFamilyGuides(): GuideV2[] {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return [];
    }
    const raw = window.localStorage.getItem(ELDER_GUIDES_CACHE_KEY);
    if (!raw) return [];
    const parsed = GuideArraySchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data.filter((g) => g.source === "family");
  } catch {
    return [];
  }
}

/** Saves fetched family guides to localStorage safely inside try/catch. */
export function saveCachedFamilyGuides(guides: GuideV2[]): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(ELDER_GUIDES_CACHE_KEY, JSON.stringify(guides));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/** Clears cached family guides when the elder phone is unpaired or revoked. */
export function clearCachedFamilyGuides(): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.removeItem(ELDER_GUIDES_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}
