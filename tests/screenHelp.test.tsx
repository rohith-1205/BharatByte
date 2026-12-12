/**
 * Component tests for ScreenHelp: mocked local OCR, saffron ring vs fallback,
 * automatic step synchronization via screen keywords, guide selection, and strict no-upload privacy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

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

  it("current step found -> rings button, does not advance, says 'You're on the right screen. Tap the circled button.'", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const onStepSynced = vi.fn();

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
          text: "New",
          confidence: 92,
          box: { x: 96, y: 500, width: 45, height: 32 },
        },
        {
          text: "Address",
          confidence: 91,
          box: { x: 146, y: 500, width: 90, height: 32 },
        },
      ],
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={1}
        lang="en"
        onStepSynced={onStepSynced}
      />
    );

    const canvas = await screen.findByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    expect(canvas).toHaveAttribute("data-has-ring", "true");
    expect(onStepSynced).not.toHaveBeenCalled();
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();

    expect(
      screen.getByText("You're on the right screen. Tap the circled button.")
    ).toBeInTheDocument();
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "You're on the right screen. Tap the circled button.",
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
          text: "New",
          confidence: 90,
          box: { x: 64, y: 100, width: 40, height: 24 },
        },
        {
          text: "Address",
          confidence: 90,
          box: { x: 108, y: 100, width: 80, height: 24 },
        },
        {
          text: "Add",
          confidence: 92,
          box: { x: 20, y: 300, width: 40, height: 24 },
        },
        {
          text: "New",
          confidence: 92,
          box: { x: 64, y: 300, width: 40, height: 24 },
        },
        {
          text: "Address",
          confidence: 92,
          box: { x: 108, y: 300, width: 80, height: 24 },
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
    "neither/ambiguous (%s) -> no ring, no advance, offers Tell me what you see / Go back one step / Back to the guide",
    async (_caseName, words) => {
      const onStepSynced = vi.fn();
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
          onStepSynced={onStepSynced}
        />
      );

      const canvas = await screen.findByLabelText(
        "Screenshot with sensitive numbers blacked out"
      );
      expect(canvas).toHaveAttribute("data-has-ring", "false");
      expect(onStepSynced).not.toHaveBeenCalled();
      expect(
        screen.getByText("This looks like a different screen.")
      ).toBeInTheDocument();
      expect(speechMocks.speak).toHaveBeenCalledWith(
        "This looks like a different screen.",
        "en"
      );
      expect(
        screen.getByRole("button", { name: "Tell me what you see" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Go back one step" })
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Back to the guide" })
      ).toBeInTheDocument();
    }
  );

  it("next step found -> advances exactly one step, says finished, and rings next step button", async () => {
    const onStepSynced = vi.fn();

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 410,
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
          text: "Add",
          confidence: 93,
          box: { x: 40, y: 500, width: 50, height: 32 },
        },
        {
          text: "New",
          confidence: 92,
          box: { x: 96, y: 500, width: 45, height: 32 },
        },
        {
          text: "Address",
          confidence: 91,
          box: { x: 146, y: 500, width: 90, height: 32 },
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

    await waitFor(() => expect(onStepSynced).toHaveBeenCalledWith(1));
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();
    const canvas = await screen.findByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    expect(canvas).toHaveAttribute("data-has-ring", "true");
    expect(
      screen.getByText(
        /Well done, that step is finished\. Tap 'Add New Address' near the top\. Tap the circled button\./i
      )
    ).toBeInTheDocument();
  });

  it("never skips two steps forward or jumps backwards from a screenshot", async () => {
    const onStepSynced = vi.fn();

    // At step 1 (index 0), OCR has Step 3 map keywords/button (Confirm & proceed) -> must NOT jump to step 3!
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 300,
      words: [
        { text: "Search", confidence: 92, box: { x: 24, y: 120, width: 65, height: 26 } },
        { text: "an", confidence: 92, box: { x: 94, y: 120, width: 25, height: 26 } },
        { text: "area", confidence: 92, box: { x: 124, y: 120, width: 45, height: 26 } },
        { text: "or", confidence: 92, box: { x: 174, y: 120, width: 25, height: 26 } },
        { text: "address", confidence: 92, box: { x: 204, y: 120, width: 80, height: 26 } },
        { text: "Confirm", confidence: 93, box: { x: 40, y: 650, width: 80, height: 30 } },
        { text: "&", confidence: 91, box: { x: 125, y: 650, width: 20, height: 30 } },
        { text: "proceed", confidence: 93, box: { x: 150, y: 650, width: 80, height: 30 } },
      ],
    });

    const firstView = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={0}
        lang="en"
        onStepSynced={onStepSynced}
      />
    );

    expect(
      await screen.findByText("This looks like a different screen.")
    ).toBeInTheDocument();
    expect(onStepSynced).not.toHaveBeenCalled();
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    firstView.unmount();

    // At step 3 (index 2), OCR has Step 1 button (Home) -> must NOT jump backwards!
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      ms: 300,
      words: [
        { text: "Home", confidence: 92, box: { x: 24, y: 40, width: 70, height: 26 } },
        { text: "Instamart", confidence: 91, box: { x: 100, y: 40, width: 80, height: 26 } },
      ],
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggyChangeAddressGuide}
        stepIndex={2}
        lang="en"
        onStepSynced={onStepSynced}
      />
    );

    expect(
      await screen.findByText("This looks like a different screen.")
    ).toBeInTheDocument();
    expect(onStepSynced).not.toHaveBeenCalled();
    expect(screen.getByText("Step 3 of 4")).toBeInTheDocument();
  });

  it("runs OCR, renders Ask about this screen, and keeps all guides collapsed behind 'See all guides (3)' until tapped", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "123456", confidence: 90, box: { x: 10, y: 10, width: 60, height: 24 } },
        { text: "Unknown", confidence: 88, box: { x: 20, y: 140, width: 80, height: 24 } },
      ],
      ms: 210,
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        paired={false}
      />
    );

    expect(
      await screen.findByText("Ask about this screen")
    ).toBeInTheDocument();
    expect(ocrMocks.readScreenshot).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText(/1 sensitive number hidden/)
    ).toBeInTheDocument();

    const seeAllBtn = screen.getByRole("button", { name: "See all guides (3)" });
    expect(seeAllBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Change Swiggy Delivery Address" })
    ).toBeNull();

    fireEvent.click(seeAllBtn);
    expect(seeAllBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Change Swiggy Delivery Address" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Make a WhatsApp Video Call" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Book an Uber Ride" })
    ).toBeInTheDocument();
  });
});
