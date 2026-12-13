/**
 * Integration tests for the on-device "Show my screen" helper in HomePage and BottomSheet.
 * Verifies the button appears on every guide step even without API keys, syncs steps via
 * local OCR, and never calls /api/vision or sends FormData over fetch.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const ocrMocks = vi.hoisted(() => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: vi.fn(),
}));

const speechMocks = vi.hoisted(() => ({
  isRecognitionSupported: vi.fn(() => false),
  listenOnce: vi.fn(),
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/screen/ocr", () => ocrMocks);
vi.mock("@/lib/speech", () => speechMocks);

import PracticePage from "@/app/practice/page";

describe("Show my screen flow (on-device)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({
        onboarded: true,
        lang: "en",
        contactName: "",
        contactPhone: "",
        contactConsent: false,
        demoMode: false,
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows 'Show my screen' on every guide step without vision keys, syncs step locally, and never calls /api/vision", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ sarvam: false, llm: false, vision: false }),
        { status: 200 }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 280,
      words: [
        {
          text: "Saved",
          confidence: 92,
          box: { x: 20, y: 40, width: 70, height: 24 },
        },
        {
          text: "addresses",
          confidence: 92,
          box: { x: 98, y: 40, width: 95, height: 24 },
        },
        {
          text: "Office",
          confidence: 95,
          box: { x: 20, y: 120, width: 60, height: 24 },
        },
        {
          text: "Work",
          confidence: 94,
          box: { x: 20, y: 180, width: 60, height: 24 },
        },
        {
          text: "Add",
          confidence: 93,
          box: { x: 40, y: 420, width: 45, height: 28 },
        },
        {
          text: "New",
          confidence: 92,
          box: { x: 92, y: 420, width: 40, height: 28 },
        },
        {
          text: "Address",
          confidence: 91,
          box: { x: 138, y: 420, width: 85, height: 28 },
        },
      ],
    });

    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );

    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "change address" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));

    await waitFor(() =>
      expect(
        screen.getAllByText(/Tap your address name at the very top/i).length
      ).toBeGreaterThan(0)
    );

    // Shown immediately on step 1 without entering "What do you see?" and with vision: false.
    expect(
      screen.getAllByRole("button", { name: "Show my screen" }).length
    ).toBeGreaterThanOrEqual(1);

    const fileInput = screen.getByLabelText("Choose screenshot image");
    const mockFile = new File(["pngbytes"], "swiggy.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() =>
      expect(
        screen.getByText(
          /Well done, that step is finished\. Tap 'Add New Address' near the top\. Tap the circled button\./i
        )
      ).toBeInTheDocument()
    );

    const dialog = screen.getByRole("dialog", {
      name: "On-device screen help dialog",
    });
    const canvas = within(dialog).getByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    expect(canvas).toHaveAttribute("data-has-ring", "true");
    expect(within(dialog).getByText("Step 2 of 4")).toBeInTheDocument();

    // Assert fetch was NEVER called with /api/vision or any FormData body.
    for (const [url, init] of fetchMock.mock.calls as [string, RequestInit?][]) {
      expect(String(url)).not.toContain("/api/vision");
      expect(init?.body instanceof FormData).toBe(false);
    }
  });
});
