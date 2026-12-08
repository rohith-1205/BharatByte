/**
 * Component tests for ScreenHelp: mocked local OCR, saffron ring vs fallback,
 * automatic step synchronization via screen keywords, guide selection, and strict no-upload privacy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const ocrMocks = vi.hoisted(() => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: vi.fn(),
}));

const speechMocks = vi.hoisted(() => ({
  speak: vi.fn().mockResolvedValue(undefined),
  stopAllSpeech: vi.fn(),
}));

vi.mock("@/lib/screen/ocr", () => ocrMocks);
vi.mock("@/lib/speech", () => speechMocks);

import { ScreenHelp } from "@/components/ScreenHelp";
import { swiggyChangeAddressGuide } from "@/lib/guides";

describe("ScreenHelp", () => {
  const dummyBlob = new Blob(["fake-image"], { type: "image/png" });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws a ring and speaks simple_text + Tap the circled button when found", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 320,
      words: [
        {
          text: "Saved",
          confidence: 92,
          box: { x: 20, y: 40, width: 80, height: 24 },
        },
        {
          text: "addresses",
          confidence: 91,
          box: { x: 108, y: 40, width: 100, height: 24 },
        },
        {
          text: "Home",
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
          box: { x: 40, y: 500, width: 50, height: 32 },
        },
        {
          text: "address",
          confidence: 91,
          box: { x: 96, y: 500, width: 90, height: 32 },
        },
      ],
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={1}
        lang="en"
      />
    );

    const canvas = await screen.findByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    expect(canvas).toHaveAttribute("data-has-ring", "true");

    expect(
      screen.getByText(/Tap 'Add address' at the bottom\. Tap the circled button\./i)
    ).toBeInTheDocument();
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "Tap 'Add address' at the bottom. Tap the circled button.",
      "en"
    );

    // Confirm all four action buttons render below the screenshot.
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repeat" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tell me what you see" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Back to the guide" })
    ).toBeInTheDocument();

    // Privacy: never uploads image bytes via fetch / FormData / /api/vision.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [
      "multiple",
      [
        {
          text: "Add",
          confidence: 90,
          box: { x: 20, y: 100, width: 40, height: 24 },
        },
        {
          text: "address",
          confidence: 90,
          box: { x: 66, y: 100, width: 80, height: 24 },
        },
        {
          text: "Add",
          confidence: 92,
          box: { x: 20, y: 300, width: 40, height: 24 },
        },
        {
          text: "address",
          confidence: 92,
          box: { x: 66, y: 300, width: 80, height: 24 },
        },
      ],
    ],
    [
      "not_found",
      [
        {
          text: "Settings",
          confidence: 91,
          box: { x: 20, y: 100, width: 80, height: 24 },
        },
      ],
    ],
    ["no_text", []],
  ])(
    "shows no ring and fallback message for %s",
    async (_caseName, words) => {
      ocrMocks.readScreenshot.mockResolvedValueOnce({
        ms: 210,
        words,
      });

      render(
        <ScreenHelp
          imageBlob={dummyBlob}
          activeGuide={swiggyChangeAddressGuide}
          stepIndex={1}
          lang="en"
        />
      );

      const canvas = await screen.findByLabelText(
        "Screenshot with sensitive numbers blacked out"
      );
      expect(canvas).toHaveAttribute("data-has-ring", "false");
      expect(
        screen.getByText("I'm not sure which button. Tell me what you see.")
      ).toBeInTheDocument();
      expect(speechMocks.speak).toHaveBeenCalledWith(
        "I'm not sure which button. Tell me what you see.",
        "en"
      );
    }
  );

  it("syncs the guide to step 3 when OCR words match step 3 keywords", async () => {
    const onStepSynced = vi.fn();

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 410,
      words: [
        {
          text: "House",
          confidence: 92,
          box: { x: 24, y: 120, width: 70, height: 26 },
        },
        {
          text: "Flat",
          confidence: 91,
          box: { x: 110, y: 120, width: 60, height: 26 },
        },
        {
          text: "Area",
          confidence: 90,
          box: { x: 24, y: 200, width: 60, height: 26 },
        },
      ],
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={0}
        lang="en"
        onStepSynced={onStepSynced}
      />
    );

    await waitFor(() => expect(onStepSynced).toHaveBeenCalledWith(2));
    expect(screen.getByText("Step 3 of 4")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Type your house number first, then your area\. Tap the circled button\./i
      )
    ).toBeInTheDocument();
  });

  it("asks which task and renders the 3 guide buttons when there is no active guide", async () => {
    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
      />
    );

    expect(
      screen.getByText("Which task do you need help with?")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Change Swiggy Delivery Address" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Make a WhatsApp Video Call" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Book an Uber Ride" })
    ).toBeInTheDocument();
    expect(ocrMocks.readScreenshot).not.toHaveBeenCalled();
  });
});
