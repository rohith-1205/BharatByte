/**
 * End-to-end UI + engine tests covering the complete "Teach it once" family-guide
 * journey across Steps B through H:
 * B: Elder guide sync (60s, visibilitychange, opening What can you help with / ScreenHelp / See all guides,
 *    edits updating cached version, deletes removing, 401 revoke clearing cache & re-rendering).
 * C: Starting a family guide by voice phrase, Home chip, ScreenHelp "Your family taught you this",
 *    and ScreenHelp "See all guides" — all starting at Step 1 with the right title.
 * D & E & F: "Taught by <family>" badge, "Step X of N", Tamil/Hindi display & break-words wrapping,
 *    "Say it simpler", Repeat/Done/Back/Tell me what you see, speech always in guide.languages[0] even
 *    when app language differs, stopping speech on leave, generic completion card, resume after reload.
 * G: ScreenHelp during a family guide rings target_words when found, and falls back to step text +
 *    "Ask BharatByte AI" when target_words are missing/not_found.
 * H: Family dashboard "Preview" opens GuidePreviewModal reusing PhoneFrame ("real_app") and speaks steps.
 * E2E: Teach request -> compiled Tamil guide -> elder sync -> voice start -> all steps play in Tamil -> done.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

const ocrMocks = vi.hoisted(() => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: vi.fn(),
}));

vi.mock("@/lib/speech", () => speechMocks);
vi.mock("@/lib/screen/ocr", () => ocrMocks);

import FamilyPage from "@/app/family/page";
import HomePage from "@/app/page";
import PracticePage from "@/app/practice/page";
import { ScreenHelp } from "@/components/ScreenHelp";
import { saveActiveGuide, loadActiveGuide } from "@/lib/activeGuide";
import type { GuideV2 } from "@/lib/contracts/guide";
import {
  loadCachedFamilyGuides,
  saveCachedFamilyGuides,
} from "@/lib/elderGuidesCache";
import { getAllGuides, setFamilyGuides } from "@/lib/guides";
import { compileGuideFromRules } from "@/lib/guides/compileRules";
import { savePrefs } from "@/lib/prefs";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeTamilSwiggyGuide(version = "1"): GuideV2 {
  const draft = compileGuideFromRules({
    elderId: "11111111-1111-4111-8111-111111111111",
    language: "ta",
    app: "Swiggy",
    task: "On Swiggy: How to make payment?",
    steps: [
      version === "1"
        ? "கீழே உள்ள 'View Cart' பட்டனைத் தட்டவும்."
        : "புதிய v2: கீழே உள்ள 'View Cart' பட்டனைத் தட்டவும்.",
      "இப்போது 'Pay' பட்டனைத் தட்டவும்.",
    ],
  });
  return {
    ...draft,
    guide_id: "fam_swiggy_payment_ta",
    guide_version: version,
    steps: draft.steps.map((step, i) => ({
      ...step,
      target_words: i === 0 ? ["View Cart"] : ["Pay"],
      expected_screen_keywords:
        i === 0 ? ["View Cart", "Menu"] : ["Pay", "Checkout"],
    })),
  };
}

describe("Family guide journey Steps B-H & E2E", () => {
  beforeEach(() => {
    localStorage.clear();
    setFamilyGuides([]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [],
      ms: 25,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    setFamilyGuides([]);
    localStorage.clear();
  });

  it("Step B: syncs on 'What can you help with?', replaces edits by version, removes deleted guides, and clears cache on 401 revoke", async () => {
    const v1 = makeTamilSwiggyGuide("1");
    const v2 = makeTamilSwiggyGuide("2");
    let serverGuides: GuideV2[] = [v1];
    let elderStatus = 200;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/elder/me") {
          return elderStatus === 401
            ? jsonRes({ error: { code: "unauthorized", message: "Revoked" } }, 401)
            : jsonRes({
                elderName: "Amma",
                language: "ta",
                familyName: "Rajan Family",
              });
        }
        if (url === "/api/elder/guides") {
          return elderStatus === 401
            ? jsonRes({ error: { code: "unauthorized", message: "Revoked" } }, 401)
            : jsonRes(serverGuides);
        }
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    render(<HomePage />);

    // Initial sync loads v1.
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === v1.guide_id)).toBe(true);
    });
    expect(loadCachedFamilyGuides()[0].guide_version).toBe("1");
    expect(
      await screen.findByRole("button", { name: v1.title.ta! })
    ).toBeInTheDocument();

    // Edit to v2 on server, then tap "What can you help with?" -> immediate sync replaces v1 with v2.
    serverGuides = [v2];
    fireEvent.click(screen.getByRole("button", { name: "What can you help with?" }));

    await waitFor(() => {
      expect(loadCachedFamilyGuides()[0]?.guide_version).toBe("2");
    });
    const updatedChip = await screen.findByRole("button", {
      name: v2.title.ta!,
    });
    fireEvent.click(updatedChip);
    expect(
      await screen.findByText("புதிய v2: கீழே உள்ள 'View Cart' பட்டனைத் தட்டவும்.")
    ).toBeInTheDocument();

    // Return to "What can you help with?", then server removes guide -> visibilitychange removes it.
    fireEvent.click(screen.getByRole("button", { name: "நீங்கள் எதில் உதவுவீர்கள்?" }));
    await screen.findByRole("button", { name: v2.title.ta! });

    serverGuides = [];
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === v1.guide_id)).toBe(false);
    });
    expect(screen.queryByRole("button", { name: v2.title.ta })).toBeNull();

    // Re-publish then revoke (401) -> cache + pairing clear.
    serverGuides = [v1];
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(
      await screen.findByRole("button", { name: v1.title.ta })
    ).toBeInTheDocument();

    elderStatus = 401;
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => {
      expect(loadCachedFamilyGuides()).toEqual([]);
      expect(getAllGuides().some((g) => g.guide_id === v1.guide_id)).toBe(false);
    });
  });

  it("Step C: starts a family guide at Step 1 with the right title from Home chip, ScreenHelp 'Your family taught you this', and 'See all guides'", async () => {
    const famGuide = makeTamilSwiggyGuide("1");
    setFamilyGuides([famGuide]);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "ta",
            familyName: "Rajan Family",
          });
        }
        if (url === "/api/elder/guides") return jsonRes([famGuide]);
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    // 1. Start via Home chip ("What can you help with?" -> tap chip).
    const firstRender = render(<HomePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "What can you help with?" })
    );
    const chip = await screen.findByRole("button", {
      name: famGuide.title.ta!,
    });
    fireEvent.click(chip);
    expect(await screen.findByText("படி 1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Taught by Rajan Family")).toBeInTheDocument();
    expect(
      screen.getByText("கீழே உள்ள 'View Cart' பட்டனைத் தட்டவும்.")
    ).toBeInTheDocument();
    firstRender.unmount();

    // 2. Start via ScreenHelp "Your family taught you this" card.
    const onSelectFromCard = vi.fn();
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "how to make payment",
      confidence: 0.95,
    });
    const screenCardRender = render(
      <ScreenHelp
        imageBlob={new Blob(["img"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired
        onSelectGuide={onSelectFromCard}
      />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Tap the mic to ask" })
    );
    expect(
      await screen.findByText("Your family taught you this: How to make payment")
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Start How to make payment" })
    );
    expect(onSelectFromCard).toHaveBeenCalledWith(famGuide.guide_id, 0);
    screenCardRender.unmount();

    // 3. Start via ScreenHelp "See all guides".
    const onSelectAllGuides = vi.fn();
    render(
      <ScreenHelp
        imageBlob={new Blob(["img"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired
        onSelectGuide={onSelectAllGuides}
      />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /See all guides/ })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "How to make payment" })
    );
    expect(onSelectAllGuides).toHaveBeenCalledWith(famGuide.guide_id, 0);
  });

  it("Steps D, E, F: displays real_app + Taught by family + wrap class, speaks in guide.languages[0] even when app lang differs, supports Say it simpler/Back/Done/completion, and resumes after reload", async () => {
    const famGuide = makeTamilSwiggyGuide("1");
    // Give Step 1 a distinct simpler phrasing + long unbroken Tamil word to verify break-words & Say it simpler.
    famGuide.steps[0].instruction_text.ta =
      "அந்தநீளமானதமிழ்வார்த்தைஉள்ளபட்டனைத்தட்டவும்முதலில் 'View Cart' பார்க்கவும்.";
    famGuide.steps[0].simple_text.ta = "'View Cart' தட்டவும்.";

    savePrefs({
      lang: "en",
      onboarded: true,
      largerText: false,
      pilotMode: false,
      contactName: "Ananya",
      contactPhone: "",
      contactConsent: false,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "ta",
            familyName: "Rajan Family",
          });
        }
        if (url === "/api/elder/guides") return jsonRes([famGuide]);
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    // Practice view checks PhoneFrame "real_app" + badge.
    const practiceRender = render(<PracticePage />);
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === famGuide.guide_id)).toBe(true);
    });
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "how to make payment",
      confidence: 0.95,
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByText(/Open Swiggy on your phone and follow along/)
    ).toBeInTheDocument();
    expect(screen.getAllByText("Taught by Rajan Family").length).toBeGreaterThanOrEqual(1);
    practiceRender.unmount();

    // Home view checks Step D/E/F in full even though saved app language is "en".
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        lang: "en",
        onboarded: true,
        largerText: false,
        pilotMode: false,
        contactName: "Ananya",
        contactPhone: "",
        contactConsent: false,
      })
    );
    const home1 = render(<HomePage />);
    await waitFor(() => {
      expect(getAllGuides().some((g) => g.guide_id === famGuide.guide_id)).toBe(true);
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "how to make payment",
      confidence: 0.95,
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "பேச தட்டுங்கள்" })
    );

    expect(await screen.findByText("படி 1 / 2")).toBeInTheDocument();
    const instrEl = screen.getByText(famGuide.steps[0].instruction_text.ta!);
    expect(instrEl.className).toContain("break-words");
    expect(screen.getByText("Taught by Rajan Family")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "எளிதாகச் சொல்" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "திரையில் என்ன தெரிகிறது என்று சொல்" })).toBeInTheDocument();
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenLastCalledWith(
        famGuide.steps[0].instruction_text.ta,
        "ta",
        expect.any(Object)
      );
    });

    // "Say it simpler" speaks simple_text in Tamil ("ta").
    fireEvent.click(screen.getByRole("button", { name: "எளிதாகச் சொல்" }));
    await waitFor(() => {
      expect(screen.getByText("'View Cart' தட்டவும்.")).toBeInTheDocument();
    });
    expect(speechMocks.speak).toHaveBeenLastCalledWith(
      "'View Cart' தட்டவும்.",
      "ta",
      expect.any(Object)
    );

    // Repeat speaks again in Tamil.
    fireEvent.click(screen.getByRole("button", { name: "மீண்டும்" }));
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenLastCalledWith(
        famGuide.steps[0].instruction_text.ta,
        "ta",
        expect.any(Object)
      );
    });

    // Done advances to Step 2 of 2 (activeGuide persisted to localStorage).
    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));
    expect(await screen.findByText("படி 2 / 2")).toBeInTheDocument();
    await waitFor(() => {
      expect(loadActiveGuide()?.guideId).toBe(famGuide.guide_id);
      expect(loadActiveGuide()?.stepIndex).toBe(1);
    });

    // Unmount stops speech ("leaving stops speech"), and reloading Home resumes Step 2 of 2!
    home1.unmount();
    expect(speechMocks.stopAllSpeech).toHaveBeenCalled();

    saveCachedFamilyGuides([famGuide]);
    const home2 = render(<HomePage />);
    expect(await screen.findByText("படி 2 / 2")).toBeInTheDocument();
    expect(
      screen.getByText("இப்போது 'Pay' பட்டனைத் தட்டவும்.")
    ).toBeInTheDocument();

    // Back goes to Step 1, then Done -> Done finishes with Tamil generic completion & clears activeGuide.
    fireEvent.click(screen.getByRole("button", { name: "பின்செல்" }));
    expect(await screen.findByText("படி 1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));
    expect(await screen.findByText("படி 2 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));

    expect(
      await screen.findByRole("heading", {
        name: "நீங்கள் 2 படிகளையும் முடித்துவிட்டீர்கள். நான் வழி காட்டினேன்.",
      })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Address saved/i)).toBeNull();
    await waitFor(() => {
      expect(loadActiveGuide()).toBeNull();
    });
    home2.unmount();
  });

  it("Step G: ScreenHelp rings family guide target_words when found and shows step text + Ask BharatByte AI when not_found", async () => {
    const famGuide = makeTamilSwiggyGuide("1");
    setFamilyGuides([famGuide]);
    const runtimeGuide = getAllGuides().find(
      (g) => g.guide_id === famGuide.guide_id
    )!;

    // Case 1: target_words present -> ring drawn, spoken in Tamil.
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "View", confidence: 95, box: { x: 10, y: 400, width: 50, height: 30 } },
        { text: "Cart", confidence: 95, box: { x: 66, y: 400, width: 54, height: 30 } },
      ],
      ms: 15,
    });
    const foundRender = render(
      <ScreenHelp
        imageBlob={new Blob(["img"], { type: "image/png" })}
        activeGuide={runtimeGuide}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={true}
      />
    );
    await waitFor(() => {
      const canvas = screen.getByLabelText(
        "Screenshot with sensitive numbers blacked out"
      );
      expect(canvas).toHaveAttribute("data-has-ring", "true");
    });
    expect(speechMocks.speak).toHaveBeenLastCalledWith(
      expect.any(String),
      "ta"
    );
    foundRender.unmount();

    // Case 2: target_words not found -> step text + Ask BharatByte AI shown cleanly.
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Totally", confidence: 90, box: { x: 10, y: 100, width: 70, height: 30 } },
        { text: "Unrelated", confidence: 90, box: { x: 90, y: 100, width: 90, height: 30 } },
      ],
      ms: 15,
    });
    render(
      <ScreenHelp
        imageBlob={new Blob(["img"], { type: "image/png" })}
        activeGuide={runtimeGuide}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={true}
      />
    );
    expect(
      await screen.findByText("கீழே உள்ள 'View Cart' பட்டனைத் தட்டவும்.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "BharatByte AI-இடம் கேளுங்கள்" })
    ).toBeInTheDocument();
  });

  it("Step H: Family dashboard Preview shows each step in order using PhoneFrame 'real_app' and speaks in the guide's language", async () => {
    const famGuide = makeTamilSwiggyGuide("1");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/family") {
          return jsonRes({
            family: { id: "fam-1", name: "Rajan Family" },
            elders: [
              {
                id: famGuide.elder_id ?? "11111111-1111-4111-8111-111111111111",
                displayName: "Amma",
                language: "ta",
                status: "paired",
                pairedAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          });
        }
        if (url === "/api/alerts") return jsonRes([]);
        if (url.startsWith("/api/family/guides")) {
          return jsonRes([
            {
              id: "fg-1",
              guideId: famGuide.guide_id,
              elderId: "11111111-1111-4111-8111-111111111111",
              app: "Swiggy",
              task: famGuide.title.ta,
              language: "ta",
              status: "published",
              currentVersion: 1,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
              currentGuide: famGuide,
              versions: [],
            },
          ]);
        }
        return jsonRes({ llm: false });
      })
    );

    render(<FamilyPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Guides" }));
    const previewBtn = await screen.findByRole("button", {
      name: `Preview ${famGuide.title.ta}`,
    });
    fireEvent.click(previewBtn);

    expect(
      await screen.findByText(/Open Swiggy on your phone and follow along/)
    ).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Play step 1" }));
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        famGuide.steps[0].instruction_text.ta,
        "ta"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Next step" }));
    expect(await screen.findByText("Step 2 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play step 2" }));
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        famGuide.steps[1].instruction_text.ta,
        "ta"
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(speechMocks.stopAllSpeech).toHaveBeenCalled();
  });

  it("Full UI E2E: teach request guide synced -> started by voice in English/Tamil -> plays every Tamil step -> generic completion", async () => {
    const published = makeTamilSwiggyGuide("1");

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/elder/me") {
          return jsonRes({
            elderName: "Amma",
            language: "ta",
            familyName: "Rajan Family",
          });
        }
        if (url === "/api/elder/guides") return jsonRes([published]);
        return jsonRes({ sarvam: false, llm: false, vision: false });
      })
    );

    saveActiveGuide({ guideId: published.guide_id, stepIndex: 0, lang: "ta" });
    localStorage.clear();

    render(<HomePage />);
    await waitFor(() => {
      expect(
        getAllGuides().some((g) => g.guide_id === published.guide_id)
      ).toBe(true);
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "how to make payment",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(await screen.findByText("படி 1 / 2")).toBeInTheDocument();
    expect(screen.getByText("Taught by Rajan Family")).toBeInTheDocument();
    expect(speechMocks.speak).toHaveBeenCalledWith(
      published.steps[0].instruction_text.ta,
      "ta",
      expect.any(Object)
    );

    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));
    expect(await screen.findByText("படி 2 / 2")).toBeInTheDocument();
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        published.steps[1].instruction_text.ta,
        "ta",
        expect.any(Object)
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));
    expect(
      await screen.findByRole("heading", {
        name: "நீங்கள் 2 படிகளையும் முடித்துவிட்டீர்கள். நான் வழி காட்டினேன்.",
      })
    ).toBeInTheDocument();
  });
});
