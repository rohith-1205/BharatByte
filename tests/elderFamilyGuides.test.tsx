/**
 * Tests for elder-side family guide registry, GET /api/elder/guides fetching,
 * offline localStorage caching & unpair clearing, "From your family" chips,
 * voice routing in the guide's own language with "real_app" screen, and official compatibility.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);

import PracticePage from "@/app/practice/page";
import { buildAlertSummary } from "@/lib/alerts/summary";
import type { GuideV2 } from "@/lib/contracts/guide";
import {
  clearCachedFamilyGuides,
  loadCachedFamilyGuides,
  saveCachedFamilyGuides,
} from "@/lib/elderGuidesCache";
import { getAllGuides, setFamilyGuides } from "@/lib/guides";
import { detectGuide } from "@/lib/router";

const SAMPLE_FAMILY_GUIDE: GuideV2 = {
  app_id: "youtube",
  guide_id: "fam_yt_songs",
  guide_version: "1",
  source: "family",
  languages: ["ta"],
  elder_id: "elder-1",
  title: { ta: "பாடல் தேடுவது" },
  start_phrases: ["youtube pattu podu", "பாடல் தேடுவது"],
  steps: [
    {
      step_id: "step_01",
      screen: "real_app",
      target: null,
      instruction_text: { ta: "மேலே உள்ள Search பொத்தானைத் தட்டவும்." },
      simple_text: { ta: "Search பொத்தானைத் தட்டவும்." },
      expected_screen_keywords: [],
      completion_signal: "user_says_done",
      next_step: "step_02",
      target_words: ["Search"],
    },
    {
      step_id: "step_02",
      screen: "real_app",
      target: null,
      instruction_text: { ta: "முதல் வீடியோவில் Play தட்டவும்." },
      simple_text: { ta: "Play தட்டவும்." },
      expected_screen_keywords: [],
      completion_signal: "user_says_done",
      next_step: null,
      target_words: ["Play"],
    },
  ],
};

describe("Elder runtime family guides + offline cache", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCachedFamilyGuides();
    setFamilyGuides([]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true, demoMode: false })
    );
  });

  afterEach(() => {
    cleanup();
    setFamilyGuides([]);
    clearCachedFamilyGuides();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fetches paired family guides, displays them in chips with 'From your family', and starts via voice in guide's own Tamil language on real_app", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/elder/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                elderName: "Amma",
                language: "ta",
                familyName: "Rajan Family",
              }),
              { status: 200 }
            )
          );
        }
        if (u === "/api/elder/guides") {
          return Promise.resolve(
            new Response(JSON.stringify([SAMPLE_FAMILY_GUIDE]), { status: 200 })
          );
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      })
    );

    render(<PracticePage />);

    // Wait for paired guides sync
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === "fam_yt_songs")).toBe(
        true
      );
    });
    // Cached locally for offline fallback
    expect(loadCachedFamilyGuides()).toHaveLength(1);

    // Open voice helper -> unknown phrase -> family guide appears with "From your family" badge
    fireEvent.click(screen.getByRole("button", { name: "Open BharatByte voice helper" }));
    const sheet = await screen.findByRole("region", {
      name: "Voice helper sheet",
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "check train timings",
      confidence: 0.95,
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));

    const chips = await within(sheet).findByRole("group", {
      name: "Available tasks",
    });
    expect(within(chips).getByText("பாடல் தேடுவது")).toBeInTheDocument();
    expect(within(chips).getByText("From your family")).toBeInTheDocument();

    // Voice phrase matching family start_phrases starts guide in Tamil ("ta") on real_app screen
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "youtube pattu podu",
      confidence: 0.95,
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Tap to speak" }));

    await waitFor(() => {
      expect(
        within(sheet).getByText("மேலே உள்ள Search பொத்தானைத் தட்டவும்.")
      ).toBeInTheDocument();
    });
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "மேலே உள்ள Search பொத்தானைத் தட்டவும்.",
      "ta",
      expect.any(Object)
    );
    expect(
      screen.getByText("Open YouTube on your phone and follow along.")
    ).toBeInTheDocument();
    expect(screen.getByText("YouTube · on your phone")).toBeInTheDocument();

    // Alert summary for the family guide includes the guide's task & app name
    const alertSummary = buildAlertSummary({
      elderName: "Amma",
      kind: "help",
      guideId: "fam_yt_songs",
      stepId: "step_01",
    });
    expect(alertSummary.summary).toContain("பாடல் தேடுவது");
    expect(alertSummary.summary).toContain("YouTube");

    // Asking for help during family guide uses family guide's app & task in hand-off (no Swiggy fallback)
    fireEvent.click(within(sheet).getByRole("button", { name: "உதவி" }));
    const handoff = await screen.findByRole("region", { name: "Family handoff" });
    expect(handoff.textContent).toContain("YouTube");
    expect(handoff.textContent).toContain("பாடல் தேடுவது");
    expect(handoff.textContent).not.toContain("Swiggy");
    fireEvent.click(within(handoff).getByRole("button", { name: "Cancel" }));

    // Advance step 1 -> step 2 -> finish: must show generic Tamil completion card & "Back to home", NEVER Swiggy "Address saved"
    speechMocks.listenOnce
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 })
      .mockResolvedValueOnce({ text: "done", confidence: 0.95 });

    fireEvent.click(within(sheet).getByRole("button", { name: "பேச தட்டுங்கள்" }));
    await waitFor(() => {
      expect(
        within(sheet).getByText("முதல் வீடியோவில் Play தட்டவும்.")
      ).toBeInTheDocument();
    });

    fireEvent.click(within(sheet).getByRole("button", { name: "பேச தட்டுங்கள்" }));
    const successCard = await screen.findByRole("region", {
      name: "Success card",
    });
    expect(
      within(successCard).getByRole("heading", {
        name: "நீங்கள் 2 படிகளையும் முடித்துவிட்டீர்கள். நான் வழி காட்டினேன்.",
      })
    ).toBeInTheDocument();
    expect(
      within(successCard).getByRole("button", { name: "Back to home" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Address saved")).toBeNull();

    // Official guides still detected normally alongside family guides
    expect(detectGuide("Swiggy address maathanum")[0]?.guide.guide_id).toBe(
      "swiggy_change_address"
    );
    expect(detectGuide("Amma-ku video call pannanum")[0]?.guide.guide_id).toBe(
      "whatsapp_video_call"
    );
    expect(detectGuide("मुझे ऑटो बुक करना है")[0]?.guide.guide_id).toBe(
      "uber_book_ride"
    );
  });

  it("loads cached family guides when fetch fails, and clears them when unpaired (401)", async () => {
    saveCachedFamilyGuides([SAMPLE_FAMILY_GUIDE]);

    // Case 1: Paired but /api/elder/guides fails -> offline cached guide still loads
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/elder/me") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                elderName: "Amma",
                language: "ta",
                familyName: "Rajan Family",
              }),
              { status: 200 }
            )
          );
        }
        if (u === "/api/elder/guides") {
          return Promise.reject(new Error("offline"));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      })
    );

    const view = render(<PracticePage />);
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === "fam_yt_songs")).toBe(
        true
      );
    });
    view.unmount();

    // Case 2: Elder unpaired/revoked -> 401 on /api/elder/me clears family guides + cache
    vi.stubGlobal(
      "fetch",
      vi.fn((url: RequestInfo | URL) => {
        const u = String(url);
        if (u === "/api/elder/me") {
          return Promise.resolve(new Response("{}", { status: 401 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      })
    );

    render(<PracticePage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === "fam_yt_songs")).toBe(
        false
      );
    });
    expect(loadCachedFamilyGuides()).toEqual([]);
  });
});
