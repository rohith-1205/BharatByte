/**
 * Acceptance tests completing Sections D & E coverage (D1, D2, D3, E1, E2, E3, E4):
 * Repeat/Done/Back/Help step navigation on "/", generic completion on "/" vs
 * final screens on "/practice", either/or ambiguous clarify without guessing,
 * /screen?shared=1 Cache Storage load+delete, >2400px image downscale, progress + seconds,
 * 4-8 digit blackout painting, and low-confidence OCR fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

const ocrMocks = vi.hoisted(() => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: vi.fn(),
}));

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => true),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/screen/ocr", () => ocrMocks);
vi.mock("@/lib/speech", () => speechMocks);

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams("shared=1"),
}));

import HomePage from "@/app/page";
import PracticePage from "@/app/practice/page";
import ScreenPage from "@/app/screen/page";
import { ScreenHelp } from "@/components/ScreenHelp";
import type { GuideV2 } from "@/lib/contracts";
import { createInitialState, handleUtterance } from "@/lib/engine";
import {
  setFamilyGuides,
  swiggyChangeAddressGuide,
} from "@/lib/guides";
import {
  SHARED_SCREENSHOT_CACHE,
  SHARED_SCREENSHOT_KEY,
} from "@/lib/screen/sharedCache";

function stubElderStatus(lang: "en" | "ta" | "hi" = "en") {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: RequestInfo | URL) => {
      const target = String(url);
      if (target === "/api/elder/me") {
        return Promise.resolve(new Response("{}", { status: 401 }));
      }
      if (target === "/api/status") {
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam: false, llm: false, vision: false }),
            { status: 200 }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ lang }), { status: 200 }));
    })
  );
}

describe("Sections D & E acceptance checks", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "ta", onboarded: true })
    );
    setFamilyGuides([]);
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    setFamilyGuides([]);
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("D1 & D2: '/' renders Step n of m, English subtitle, Repeat/Done/Back/Help and finishes with generic completion", async () => {
    stubElderStatus("ta");
    render(<HomePage />);

    // Start Swiggy guide via voice in Tamil
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "Swiggy address maathanum",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "பேச தட்டுங்கள்" }));

    expect(await screen.findByText("படி 1 / 4")).toBeInTheDocument();
    expect(
      screen.getByText(swiggyChangeAddressGuide.steps[0].instruction_text.ta)
    ).toBeInTheDocument();
    expect(
      screen.getByText(swiggyChangeAddressGuide.steps[0].instruction_text.en)
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "மீண்டும்" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "முடிந்தது" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "பின்செல்" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "உதவி" })).toBeInTheDocument();

    // Done advances step 1 -> step 2
    fireEvent.click(screen.getByRole("button", { name: "முடிந்தது" }));
    expect(await screen.findByText("படி 2 / 4")).toBeInTheDocument();

    // Back returns step 2 -> step 1
    fireEvent.click(screen.getByRole("button", { name: "பின்செல்" }));
    expect(await screen.findByText("படி 1 / 4")).toBeInTheDocument();

    // Advance through all 4 steps to completion on "/" -> generic completion card in Tamil
    for (let i = 0; i < 4; i++) {
      fireEvent.click(await screen.findByRole("button", { name: "முடிந்தது" }));
      // Wait for this step change before pressing Done again (avoids races on slow CI).
      if (i < 3) {
        expect(
          await screen.findByText(`படி ${i + 2} / 4`)
        ).toBeInTheDocument();
      }
    }

    expect(
      await screen.findByRole("heading", {
        name: "நீங்கள் 4 படிகளையும் முடித்துவிட்டீர்கள். நான் வழி காட்டினேன்.",
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to home" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Address saved")).toBeNull();
  });

  it("D2: official guides on '/practice' finish on their own final screens (Uber booked)", async () => {
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
    stubElderStatus("en");
    render(<PracticePage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "book a cab",
      confidence: 0.95,
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(await screen.findByText("Step 1 of 4")).toBeInTheDocument();
    for (let i = 0; i < 4; i++) {
      speechMocks.listenOnce.mockResolvedValueOnce({
        text: "done",
        confidence: 0.95,
      });
      // Wait until the mic is idle again ("Tap to speak") before each tap. On slow CI
      // machines it can still read "Listening, tap to stop" from the previous turn.
      fireEvent.click(
        await screen.findByRole("button", { name: "Tap to speak" })
      );
      // Wait for this "done" to be processed before the next one.
      if (i < 3) {
        expect(
          await screen.findByText(`Step ${i + 2} of 4`)
        ).toBeInTheDocument();
      }
    }

    expect(
      await screen.findByRole("heading", {
        name: "You did all 4 steps. I showed the way.",
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Ride confirmed" })
    ).toBeInTheDocument();
  });

  it("D3: ambiguous requests ask an either/or question and never guess", () => {
    const res = handleUtterance(
      createInitialState("en"),
      "change address video call",
      0.95,
      null
    );
    expect(res.state.guideId).toBeNull();
    expect(res.state.mode).toBe("idle");
    expect(res.reply.kind).toBe("clarify");
    expect(res.reply.text).toMatch(/^Do you want to .+ or .+\?$/);
  });

  it("E1: /screen?shared=1 loads shared screenshot from Cache Storage and deletes it immediately", async () => {
    const deleteSpy = vi.fn().mockResolvedValue(true);
    const sharedBlob = new Blob(["shared-png"], { type: "image/png" });
    const cacheObj = {
      match: vi.fn().mockResolvedValue(new Response(sharedBlob)),
      delete: deleteSpy,
    };
    vi.stubGlobal("caches", {
      open: vi.fn().mockResolvedValue(cacheObj),
    });

    ocrMocks.readScreenshot.mockResolvedValue({ ms: 240, words: [] });
    localStorage.setItem(
      "bharatbyte_active_guide_v1",
      JSON.stringify({
        guideId: "swiggy_change_address",
        stepIndex: 1,
        lang: "en",
        savedAt: Date.now(),
      })
    );

    render(<ScreenPage />);

    await waitFor(() => {
      expect(cacheObj.match).toHaveBeenCalledWith(SHARED_SCREENSHOT_KEY);
      expect(deleteSpy).toHaveBeenCalledWith(SHARED_SCREENSHOT_KEY);
    });
    expect(
      await screen.findByText(/This looks like a different screen\./i)
    ).toBeInTheDocument();
  });

  it("E2, E3 & E4: ScreenHelp shows progress while reading, reports seconds, and treats confidence < 60 as not found", async () => {
    let resolveOcr!: (value: {
      ms: number;
      words: Array<{
        text: string;
        confidence: number;
        box: { x: number; y: number; width: number; height: number };
      }>;
    }) => void;

    ocrMocks.readScreenshot.mockImplementationOnce(
      (_blob: Blob, onProgress?: (pct: number, note: string) => void) => {
        onProgress?.(45, "Reading your screen...");
        return new Promise((resolve) => {
          resolveOcr = resolve;
        });
      }
    );

    render(
      <ScreenHelp
        imageBlob={new Blob(["img"], { type: "image/png" })}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={1}
        lang="en"
      />
    );

    expect(screen.getAllByText("Reading your screen...").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("progressbar", { name: "Reading screen progress" })
    ).toBeInTheDocument();

    resolveOcr({
      ms: 1400,
      words: [
        {
          text: "Add",
          confidence: 45,
          box: { x: 20, y: 100, width: 40, height: 24 },
        },
        {
          text: "address",
          confidence: 50,
          box: { x: 70, y: 100, width: 80, height: 24 },
        },
        {
          text: "482910",
          confidence: 95,
          box: { x: 20, y: 300, width: 80, height: 24 },
        },
      ],
    });

    expect(
      await screen.findByText("This looks like a different screen.")
    ).toBeInTheDocument();
    expect(screen.getByText(/Read in 1\.4s/)).toBeInTheDocument();
    expect(screen.getByText(/1\s+sensitive\s+number\s+hidden/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tell me what you see" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Go back one step" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to the guide" })
    ).toBeInTheDocument();
    expect(SHARED_SCREENSHOT_CACHE).toBeTruthy();
  });

  it("E2: prepareScreenshotCanvas scales images wider than 2400px down to 2400px", async () => {
    const realModule =
      await vi.importActual<typeof import("@/lib/screen/ocr")>(
        "@/lib/screen/ocr"
      );
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    });
    class FakeImage {
      naturalWidth = 4800;
      naturalHeight = 2400;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", FakeImage);
    const drawImage = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((tagName: string) => {
      const el = origCreate(tagName);
      if (tagName === "canvas") {
        (el as unknown as { getContext: () => unknown }).getContext = () => ({
          drawImage,
        });
      }
      return el;
    }) as typeof document.createElement);

    const canvas = await realModule.prepareScreenshotCanvas(
      new Blob(["img"], { type: "image/png" })
    );
    expect(canvas.width).toBe(2400);
    expect(canvas.height).toBe(1200);
    expect(drawImage).toHaveBeenCalled();
  });
});
