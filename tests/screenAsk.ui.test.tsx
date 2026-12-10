/**
 * UI tests for the generic "Ask about this screen" flow inside ScreenHelp:
 *  - Runs local OCR first on idle screenshots, blacks out 4-8 digit numbers,
 *    and shows "Ask about this screen" alongside guide choices.
 *  - Auto-detects Uber / Swiggy screens and offers a clear suggestion + Start button.
 *  - Shows a privacy preview ("Not the picture") before sending question + words to
 *    /api/screen/ask, never sending image bytes or unredacted numbers.
 *  - Gates "Ask BharatByte AI" on llmAvailable and "Ask my family" on paired.
 *  - Displays the payment caution note when a payment button is highlighted.
 *  - Offers "Ask BharatByte AI" pre-filled with simple_text on active-guide fallback.
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScreenHelp } from "@/components/ScreenHelp";
import { getGuideById } from "@/lib/guides";

const ocrMocks = vi.hoisted(() => ({
  readScreenshot: vi.fn(),
}));

const speechMocks = vi.hoisted(() => ({
  speak: vi.fn().mockResolvedValue(undefined),
  listenOnce: vi.fn().mockResolvedValue({ text: "", confidence: 0 }),
  isRecognitionSupported: vi.fn(() => true),
}));

vi.mock("@/lib/screen/ocr", () => ({
  MAX_SCREENSHOT_SIDE: 2400,
  readScreenshot: ocrMocks.readScreenshot,
}));

vi.mock("@/lib/speech", () => ({
  speak: speechMocks.speak,
  listenOnce: speechMocks.listenOnce,
  isRecognitionSupported: speechMocks.isRecognitionSupported,
}));

const dummyBlob = new Blob(["fake-image-bytes"], { type: "image/png" });

describe("ScreenHelp Ask-about-screen UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    speechMocks.speak.mockResolvedValue(undefined);
    speechMocks.isRecognitionSupported.mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("auto-detects Uber or Swiggy screenshots from OCR words and starts that guide", async () => {
    const onSelectGuide = vi.fn();
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Plan your ride", confidence: 95, box: { x: 20, y: 40, width: 160, height: 28 } },
        { text: "Pickup now", confidence: 92, box: { x: 20, y: 80, width: 120, height: 24 } },
        { text: "For me", confidence: 90, box: { x: 160, y: 80, width: 80, height: 24 } },
      ],
      ms: 190,
    });

    const { rerender } = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        paired={false}
        onSelectGuide={onSelectGuide}
      />
    );

    expect(
      await screen.findByText("This looks like Uber. Book an Uber Ride?")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start Book an Uber Ride" }));
    expect(onSelectGuide).toHaveBeenCalledWith("uber_book_ride");

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Food", confidence: 94, box: { x: 20, y: 100, width: 60, height: 24 } },
        { text: "Instamart", confidence: 94, box: { x: 100, y: 100, width: 90, height: 24 } },
        { text: "Dineout", confidence: 91, box: { x: 200, y: 100, width: 80, height: 24 } },
      ],
      ms: 175,
    });

    rerender(
      <ScreenHelp
        imageBlob={new Blob(["second-image"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        paired={false}
        onSelectGuide={onSelectGuide}
      />
    );

    expect(
      await screen.findByText(
        "This looks like Swiggy. Change Swiggy Delivery Address?"
      )
    ).toBeInTheDocument();
  });

  it("previews before calling /api/screen/ask, sends redacted words only (no image), and rings matched word", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "123456", confidence: 92, box: { x: 10, y: 10, width: 70, height: 24 } },
        { text: "Continue", confidence: 95, box: { x: 40, y: 500, width: 120, height: 40 } },
        { text: "Cancel", confidence: 91, box: { x: 200, y: 500, width: 90, height: 40 } },
      ],
      ms: 230,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "Tap 'Continue' at the bottom.",
          target_word: "Continue",
          cannot_help: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={false}
      />
    );

    await screen.findByText("Ask about this screen");

    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "My pin is 998877 how do I go forward" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));

    expect(
      await screen.findByText(
        "I'll send your question and the words on your screen. Not the picture."
      )
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("Tap 'Continue' at the bottom.")
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe("/api/screen/ask");
    expect(init.body instanceof FormData).toBe(false);
    const parsedPayload = JSON.parse(String(init.body)) as {
      question: string;
      screenWords: string[];
      image?: unknown;
    };
    expect(parsedPayload.image).toBeUndefined();
    expect(parsedPayload.question).toContain("[REDACTED]");
    expect(parsedPayload.question).not.toContain("998877");
    expect(parsedPayload.screenWords).toEqual(["Continue", "Cancel"]);

    const canvas = screen.getByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    await waitFor(() => {
      expect(canvas).toHaveAttribute("data-has-ring", "true");
    });
  });

  it("hides AI when llmAvailable is false and gates Ask my family on paired state", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Settings", confidence: 90, box: { x: 20, y: 40, width: 90, height: 24 } },
      ],
      ms: 150,
    });

    const { rerender } = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        paired={false}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "How do I increase font size" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(
      screen.queryByRole("button", { name: "Ask BharatByte AI" })
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: "Connect your family first" })
    ).toHaveAttribute("href", "/connect");

    // When paired, "Ask my family" shows and opens the teach preview.
    rerender(
      <ScreenHelp
        imageBlob={new Blob(["paired-img"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        paired={true}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "How do I change font" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    const askFamilyBtn = await screen.findByRole("button", {
      name: "Ask my family",
    });
    fireEvent.click(askFamilyBtn);
    expect(
      await screen.findByTestId("teach-preview-text")
    ).toHaveTextContent("How do I change font");
  });

  it("shows the calm payment warning note when the AI highlights a payment button", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Pay ₹205", confidence: 94, box: { x: 40, y: 600, width: 160, height: 48 } },
      ],
      ms: 210,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            kind: "answer",
            reply_text: "Tap 'Pay ₹205' to finish checkout.",
            target_word: "Pay ₹205",
            cannot_help: false,
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      })
    );

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        paired={false}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "How do I pay now" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText(
        "This is a payment button. Check the amount first. Ask your family if you are not sure."
      )
    ).toBeInTheDocument();
  });

  it("offers Ask BharatByte AI pre-filled with simple_text when an active guide step returns not_found", async () => {
    const swiggy = getGuideById("swiggy_change_address")!;
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Enter", confidence: 93, box: { x: 40, y: 260, width: 90, height: 32 } },
        { text: "new", confidence: 92, box: { x: 136, y: 260, width: 50, height: 32 } },
        { text: "location", confidence: 92, box: { x: 192, y: 260, width: 110, height: 32 } },
      ],
      ms: 240,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "Tap 'Enter' to add a location.",
          target_word: "Enter",
          cannot_help: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggy}
        stepIndex={1}
        lang="en"
        llmAvailable={true}
        paired={false}
      />
    );

    expect(
      await screen.findByText("This looks like a different screen.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));

    const preview = await screen.findByTestId("screen-ai-preview");
    expect(preview).toHaveTextContent(swiggy.steps[1].simple_text.en);
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByText("Tap 'Enter' to add a location.")
    ).toBeInTheDocument();
  });
});
