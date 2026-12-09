/**
 * Unit tests for activeGuide localStorage persistence, 30-minute expiry, and safe fallbacks.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_GUIDE_MAX_AGE_MS,
  clearActiveGuide,
  loadActiveGuide,
  saveActiveGuide,
} from "@/lib/activeGuide";

describe("activeGuide", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("saves and loads an active guide within 30 minutes", () => {
    const baseTime = 1_700_000_000_000;
    saveActiveGuide({
      guideId: "swiggy_change_address",
      stepIndex: 2,
      lang: "ta",
      savedAt: baseTime,
    });

    const loaded = loadActiveGuide(baseTime + 5 * 60 * 1000);
    expect(loaded).toEqual({
      guideId: "swiggy_change_address",
      stepIndex: 2,
      lang: "ta",
      savedAt: baseTime,
    });

    clearActiveGuide();
    expect(loadActiveGuide(baseTime + 5 * 60 * 1000)).toBeNull();
  });

  it("returns null and clears state once older than 30 minutes", () => {
    const baseTime = 1_700_000_000_000;
    saveActiveGuide({
      guideId: "uber_book_ride",
      stepIndex: 1,
      lang: "hi",
      savedAt: baseTime,
    });

    expect(
      loadActiveGuide(baseTime + ACTIVE_GUIDE_MAX_AGE_MS)
    ).not.toBeNull();

    const expired = loadActiveGuide(baseTime + ACTIVE_GUIDE_MAX_AGE_MS + 1);
    expect(expired).toBeNull();
    expect(loadActiveGuide(baseTime + 1000)).toBeNull();
  });

  it("does not crash when localStorage throws or holds broken JSON", () => {
    window.localStorage.setItem("bharatbyte_active_guide_v1", "{bad-json");
    expect(loadActiveGuide()).toBeNull();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });

    expect(() =>
      saveActiveGuide({
        guideId: "whatsapp_video_call",
        stepIndex: 1,
        lang: "en",
      })
    ).not.toThrow();
    expect(loadActiveGuide()).toBeNull();
    expect(() => clearActiveGuide()).not.toThrow();
  });
});
