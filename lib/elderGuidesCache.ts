/**
 * Safe localStorage offline cache for an elder's family-authored guides so
 * already-synced tasks remain usable even when the phone is offline.
 */
import { z } from "zod";
import { GuideSchema, type GuideV2 } from "@/lib/contracts/guide";
import { getElderGuides } from "@/lib/elderClient";
import { setFamilyGuides } from "@/lib/guides";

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

export interface SyncFamilyGuidesOutcome {
  status: "synced" | "revoked" | "offline";
  guides: GuideV2[];
}

/**
 * Fetches published family guides for a paired elder phone, updates the runtime
 * registry + offline cache, and clears both cleanly when pairing is revoked (401).
 */
export async function syncElderFamilyGuides(): Promise<SyncFamilyGuidesOutcome> {
  const res = await getElderGuides();
  if (res.ok) {
    setFamilyGuides(res.data);
    saveCachedFamilyGuides(res.data);
    return { status: "synced", guides: res.data };
  }

  if (res.status === 401 || res.code === "unauthorized") {
    setFamilyGuides([]);
    clearCachedFamilyGuides();
    return { status: "revoked", guides: [] };
  }

  const cached = loadCachedFamilyGuides();
  setFamilyGuides(cached);
  return { status: "offline", guides: cached };
}
