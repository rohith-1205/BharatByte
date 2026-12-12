/**
 * UI tests for the generic "Ask about this screen" flow inside ScreenHelp:
 *  - Step-aware screen suggestions (Swiggy CART does not suggest address guide;
 *    Swiggy "Select your location" suggests continuing at step_02).
 *  - Question-based suggestions (family-taught guide with stripped "On <App>:"/"?" title
 *    and app badge; unrelated question hides screen suggestion and keeps "See all guides (N)" collapsed).
 *  - Scrollable WORDS ON SCREEN preview with zone badges before calling /api/screen/ask.
 *  - Gates "Ask BharatByte AI" on llmAvailable and "Ask my family" on paired.
 *  - Swiggy cart fixture with target_text "Pay ₹205" rings button + shows payment note.
 *  - Active-guide fallback offers pre-filled "Ask BharatByte AI".
 */
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScreenHelp } from "@/components/ScreenHelp";
import { loadActiveGuide, saveActiveGuide } from "@/lib/activeGuide";
import type { GuideV2 } from "@/lib/contracts/guide";
import { getGuideById, setFamilyGuides } from "@/lib/guides";
import { MESSAGES } from "@/lib/messages";
import type { ScreenLine } from "@/lib/screen/screenLines";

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

function makeFamilyPaymentGuide(): GuideV2 {
  return {
    app_id: "swiggy",
    guide_id: "fam_swiggy_payment",
    guide_version: "1.0",
    source: "family",
    languages: ["en"],
    title: { en: "On Swiggy: How to make payment?" },
    start_phrases: ["On Swiggy: How to make payment?", "make payment", "swiggy"],
    steps: [
      {
        step_id: "step_01",
        screen: "real_app",
        target: null,
        target_words: ["Pay ₹205"],
        instruction_text: { en: "Tap 'Pay ₹205' at the bottom." },
        simple_text: { en: "Tap 'Pay ₹205'." },
        expected_screen_keywords: ["Pay"],
        completion_signal: "user_says_done",
        next_step: null,
      },
    ],
  };
}

describe("ScreenHelp Ask-about-screen UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setFamilyGuides([]);
    speechMocks.speak.mockResolvedValue(undefined);
    speechMocks.isRecognitionSupported.mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    setFamilyGuides([]);
    vi.unstubAllGlobals();
  });

  it("does NOT suggest 'Change Swiggy Delivery Address' on a Swiggy cart screenshot", async () => {
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Swiggy", confidence: 94, box: { x: 20, y: 120, width: 80, height: 24 } },
        { text: "Home", confidence: 94, box: { x: 30, y: 160, width: 60, height: 24 } },
        { text: "Add", confidence: 92, box: { x: 40, y: 460, width: 50, height: 28 } },
        { text: "Items", confidence: 92, box: { x: 100, y: 460, width: 65, height: 28 } },
        { text: "Pay", confidence: 94, box: { x: 40, y: 710, width: 60, height: 42 } },
        { text: "₹205", confidence: 93, box: { x: 108, y: 710, width: 80, height: 42 } },
      ],
      ms: 190,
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

    await screen.findByText("Ask about this screen");
    expect(screen.queryByTestId("screen-step-suggestion")).toBeNull();
    expect(screen.queryByText(/Change Swiggy Delivery Address/)).toBeNull();
  });

  it("suggests Swiggy address guide on 'Select your location' screenshot and starts at step_02", async () => {
    const onSelectGuide = vi.fn();
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Select", confidence: 95, box: { x: 20, y: 120, width: 70, height: 24 } },
        { text: "your", confidence: 95, box: { x: 95, y: 120, width: 45, height: 24 } },
        { text: "location", confidence: 95, box: { x: 145, y: 120, width: 80, height: 24 } },
        { text: "Saved", confidence: 92, box: { x: 20, y: 200, width: 60, height: 24 } },
        { text: "addresses", confidence: 92, box: { x: 86, y: 200, width: 95, height: 24 } },
        { text: "Add", confidence: 93, box: { x: 30, y: 300, width: 42, height: 26 } },
        { text: "New", confidence: 93, box: { x: 78, y: 300, width: 45, height: 26 } },
        { text: "Address", confidence: 93, box: { x: 128, y: 300, width: 85, height: 26 } },
      ],
      ms: 175,
    });

    render(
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

    const suggestion = await screen.findByTestId("screen-step-suggestion");
    expect(suggestion).toHaveTextContent(
      "This looks like the saved addresses screen in Swiggy. Continue 'Change Swiggy Delivery Address' from here?"
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Start Change Swiggy Delivery Address" })
    );
    expect(onSelectGuide).toHaveBeenCalledWith("swiggy_change_address", 1);
  });

  it("shows family guide card 'Your family taught you this: How to make payment' when question matches and hides screen suggestion", async () => {
    setFamilyGuides([makeFamilyPaymentGuide()]);
    const onSelectGuide = vi.fn();

    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Select", confidence: 95, box: { x: 20, y: 120, width: 70, height: 24 } },
        { text: "your", confidence: 95, box: { x: 95, y: 120, width: 45, height: 24 } },
        { text: "location", confidence: 95, box: { x: 145, y: 120, width: 80, height: 24 } },
        { text: "Saved", confidence: 92, box: { x: 20, y: 200, width: 60, height: 24 } },
        { text: "addresses", confidence: 92, box: { x: 86, y: 200, width: 95, height: 24 } },
        { text: "Add", confidence: 93, box: { x: 30, y: 300, width: 42, height: 26 } },
        { text: "New", confidence: 93, box: { x: 78, y: 300, width: 45, height: 26 } },
        { text: "Address", confidence: 93, box: { x: 128, y: 300, width: 85, height: 26 } },
      ],
      ms: 175,
    });

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        paired={false}
        onSelectGuide={onSelectGuide}
      />
    );

    expect(await screen.findByTestId("screen-step-suggestion")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "how to make payment" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    // Screen suggestion hides once question is captured; family guide card renders above AI/Family buttons.
    await waitFor(() => {
      expect(screen.queryByTestId("screen-step-suggestion")).toBeNull();
    });
    const card = await screen.findByTestId("question-guide-suggestion");
    expect(card).toHaveTextContent(
      "Your family taught you this: How to make payment"
    );
    expect(card).toHaveTextContent("Swiggy");
    expect(card).not.toHaveTextContent("On Swiggy:");

    fireEvent.click(
      screen.getByRole("button", { name: "Start How to make payment" })
    );
    expect(onSelectGuide).toHaveBeenCalledWith("fam_swiggy_payment", 0);
  });

  it("shows no guide card for an unrelated question and expands 'See all guides (3)' only on tap", async () => {
    ocrMocks.readScreenshot.mockResolvedValueOnce({
      words: [
        { text: "Settings", confidence: 90, box: { x: 20, y: 120, width: 90, height: 24 } },
      ],
      ms: 150,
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

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "How do I increase font size" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(screen.queryByTestId("question-guide-suggestion")).toBeNull();
    expect(screen.queryByTestId("screen-step-suggestion")).toBeNull();

    const seeAllBtn = screen.getByRole("button", { name: "See all guides (3)" });
    expect(seeAllBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Book an Uber Ride" })
    ).toBeNull();

    fireEvent.click(seeAllBtn);
    expect(seeAllBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Book an Uber Ride" })
    ).toBeInTheDocument();
  });

  it("previews WORDS ON SCREEN with zone badges before sending screenLines (no image), and rings target_text", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "123456", confidence: 92, box: { x: 10, y: 120, width: 70, height: 24 } },
        { text: "Continue", confidence: 95, box: { x: 40, y: 690, width: 120, height: 40 } },
        { text: "Cancel", confidence: 91, box: { x: 200, y: 400, width: 90, height: 40 } },
      ],
      ms: 230,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "Tap 'Continue' at the bottom.",
          target_text: "Continue",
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

    const preview = await screen.findByTestId("screen-ai-preview");
    expect(preview).toHaveTextContent(
      "I'll send your question and the words on your screen. Not the picture."
    );
    expect(preview).toHaveTextContent("WORDS ON SCREEN");
    expect(preview).toHaveTextContent("Bottom");
    expect(preview).toHaveTextContent("Continue");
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
      screenLines: ScreenLine[];
      screenWords?: unknown;
      image?: unknown;
    };
    expect(parsedPayload.image).toBeUndefined();
    expect(parsedPayload.screenWords).toBeUndefined();
    expect(parsedPayload.question).toContain("[REDACTED]");
    expect(parsedPayload.question).not.toContain("998877");
    expect(parsedPayload.screenLines).toEqual([
      { text: "Continue", zone: "bottom" },
      { text: "Cancel", zone: "middle" },
    ]);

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
        { text: "Settings", confidence: 90, box: { x: 20, y: 120, width: 90, height: 24 } },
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

  it("on a real Swiggy cart fixture with target_text 'Pay ₹205', hides the address, draws the ring, and shows the payment caution note", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "00:16", confidence: 90, box: { x: 20, y: 16, width: 60, height: 22 } },
        { text: "Home", confidence: 94, box: { x: 30, y: 140, width: 60, height: 26 } },
        { text: "Arunachalam", confidence: 92, box: { x: 100, y: 140, width: 130, height: 26 } },
        { text: "Road", confidence: 92, box: { x: 240, y: 140, width: 60, height: 26 } },
        { text: "Add", confidence: 92, box: { x: 40, y: 460, width: 50, height: 28 } },
        { text: "Items", confidence: 92, box: { x: 100, y: 460, width: 65, height: 28 } },
        { text: "Pay", confidence: 94, box: { x: 40, y: 710, width: 60, height: 42 } },
        { text: "₹205", confidence: 93, box: { x: 108, y: 710, width: 80, height: 42 } },
      ],
      ms: 210,
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        return new Response(
          JSON.stringify({
            kind: "answer",
            reply_text: "Tap the green button at the bottom that says 'Pay ₹205'.",
            target_text: "Pay ₹205",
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
      { target: { value: "How do I pay for my order" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));

    const preview = await screen.findByTestId("screen-ai-preview");
    expect(preview).toHaveTextContent("Home [address hidden]");
    expect(preview).not.toHaveTextContent("Arunachalam");

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const warnings = await screen.findAllByText(
      MESSAGES.paymentButtonWarning.en
    );
    expect(warnings.length).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByText(
        "Tap the green button at the bottom that says 'Pay ₹205'."
      )
    ).not.toBeInTheDocument();

    const canvas = screen.getByLabelText(
      "Screenshot with sensitive numbers blacked out"
    );
    await waitFor(() => {
      expect(canvas).toHaveAttribute("data-has-ring", "true");
      expect(canvas).toHaveAttribute("data-ring-tone", "amber");
    });
  });

  it("offers Ask BharatByte AI pre-filled with simple_text when an active guide step returns not_found", async () => {
    const swiggy = getGuideById("swiggy_change_address")!;
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Enter", confidence: 93, box: { x: 40, y: 360, width: 90, height: 32 } },
        { text: "new", confidence: 92, box: { x: 136, y: 360, width: 50, height: 32 } },
        { text: "location", confidence: 92, box: { x: 192, y: 360, width: 110, height: 32 } },
      ],
      ms: 240,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "Tap 'Enter' to add a location.",
          target_text: "Enter",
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
    const replies = await screen.findAllByText("Tap 'Enter' to add a location.");
    expect(replies.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(MESSAGES.aiSuggestionLabel.en)).toBeInTheDocument();
  });

  it("when app lang is 'en' and elder asks a Tamil question, sends lang 'ta' and speaks reply in 'ta'", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Add", confidence: 93, box: { x: 40, y: 420, width: 50, height: 28 } },
        { text: "Items", confidence: 92, box: { x: 96, y: 420, width: 65, height: 28 } },
      ],
      ms: 195,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "'Add Items' பொத்தானைத் தட்டுங்கள்.",
          target_text: "Add Items",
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
        paired={false}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "மேலும் நிறைய உணவுகளை எப்படி add செய்வது?" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-preview");

    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("'Add Items' பொத்தானைத் தட்டுங்கள்.")
    ).toBeInTheDocument();

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { lang: string };
    expect(body.lang).toBe("ta");
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "'Add Items' பொத்தானைத் தட்டுங்கள்.",
      "ta"
    );
  });

  it("Ask my family shows specific failure messages for 401 (reconnect), 400 (shorter), and 5xx (network)", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Add", confidence: 92, box: { x: 40, y: 460, width: 50, height: 28 } },
        { text: "Items", confidence: 92, box: { x: 100, y: 460, width: 65, height: 28 } },
      ],
      ms: 170,
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "unauthorized", message: "Elder device is not signed in." },
          }),
          { status: 401, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "bad_request", message: "Invalid alert payload." },
          }),
          { status: 400, headers: { "content-type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(new Response("down", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={true}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "மேலும் நிறைய உணவுகளை எப்படி add செய்வது?" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    // 401 -> reconnect prompt + /connect link
    fireEvent.click(screen.getByRole("button", { name: "Ask my family" }));
    await screen.findByTestId("teach-preview-text");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByText(
        "This phone is not connected to your family. Connect again."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Connect again" })
    ).toHaveAttribute("href", "/connect");

    // Cancel and retry -> 400 -> shorter message hint
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask my family" }));
    await screen.findByTestId("teach-preview-text");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByText(
        "I couldn't send that message. Try saying it in a shorter way."
      )
    ).toBeInTheDocument();

    // Cancel and retry -> 500 -> fallback "Couldn't reach your family." + Try again
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask my family" }));
    await screen.findByTestId("teach-preview-text");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await screen.findByText("Couldn't reach your family.")
    ).toBeInTheDocument();
  });

  it("Close button and 'I'm done' close ScreenHelp and remove the screenshot canvas", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Add", confidence: 92, box: { x: 40, y: 420, width: 50, height: 28 } },
        { text: "Items", confidence: 92, box: { x: 96, y: 420, width: 65, height: 28 } },
      ],
      ms: 180,
    });

    const onClose1 = vi.fn();
    const { unmount } = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
        onClose={onClose1}
      />
    );

    await screen.findByText("Ask about this screen");
    expect(
      screen.getByLabelText("Screenshot with sensitive numbers blacked out")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close screen help" }));
    expect(onClose1).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText("Screenshot with sensitive numbers blacked out")
    ).toBeNull();
    expect(speechMocks.speak).toHaveBeenCalledWith(
      "Okay. Tap Show my screen whenever you need me.",
      "en"
    );
    unmount();

    const onClose2 = vi.fn();
    render(
      <ScreenHelp
        imageBlob={new Blob(["second"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
        onClose={onClose2}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "I'm done" }));
    expect(onClose2).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText("Screenshot with sensitive numbers blacked out")
    ).toBeNull();
  });

  it("Escape key and popstate close ScreenHelp", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Add", confidence: 92, box: { x: 40, y: 420, width: 50, height: 28 } },
      ],
      ms: 160,
    });

    const onCloseEsc = vi.fn();
    const { unmount } = render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
        onClose={onCloseEsc}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCloseEsc).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText("Screenshot with sensitive numbers blacked out")
    ).toBeNull();
    unmount();

    const onClosePop = vi.fn();
    render(
      <ScreenHelp
        imageBlob={new Blob(["popstate-blob"], { type: "image/png" })}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
        onClose={onClosePop}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent(window, new PopStateEvent("popstate"));
    expect(onClosePop).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByLabelText("Screenshot with sensitive numbers blacked out")
    ).toBeNull();
  });

  it("voice/text exit ('வேலை முடிந்தது. எப்படி வெளியே செல்வது?', 'बंद करो', 'I'm done') closes ScreenHelp with zero /api/screen/ask call, while 'how do I pay' still calls AI", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Pay", confidence: 94, box: { x: 40, y: 710, width: 60, height: 42 } },
      ],
      ms: 170,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "Tap 'Pay' at the bottom.",
          target_text: "Pay",
          cannot_help: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    for (const phrase of [
      "வேலை முடிந்தது. எப்படி வெளியே செல்வது?",
      "बंद करो",
      "I'm done",
    ]) {
      const onClose = vi.fn();
      const { unmount } = render(
        <ScreenHelp
          imageBlob={new Blob([phrase], { type: "image/png" })}
          activeGuide={null}
          stepIndex={0}
          lang="en"
          llmAvailable={true}
          sarvamAvailable={false}
          paired={true}
          onClose={onClose}
        />
      );

      await screen.findByText("Ask about this screen");
      fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
      fireEvent.change(
        screen.getByPlaceholderText("Type what you want to do here"),
        { target: { value: phrase } }
      );
      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByLabelText("Screenshot with sensitive numbers blacked out")
      ).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
      unmount();
    }

    // Legitimate question "how do I pay" still reaches /api/screen/ask via preview -> Send.
    render(
      <ScreenHelp
        imageBlob={new Blob(["pay"], { type: "image/png" })}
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
      { target: { value: "how do I pay" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-preview");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const payWarnings = await screen.findAllByText(
      MESSAGES.paymentButtonWarning.en
    );
    expect(payWarnings.length).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("closing ScreenHelp during an active guide preserves the saved active guide", async () => {
    const swiggy = getGuideById("swiggy_change_address")!;
    saveActiveGuide({
      guideId: swiggy.guide_id,
      stepIndex: 1,
      lang: "ta",
    });

    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Add", confidence: 93, box: { x: 30, y: 200, width: 42, height: 26 } },
        { text: "New", confidence: 93, box: { x: 78, y: 200, width: 45, height: 26 } },
        { text: "Address", confidence: 93, box: { x: 128, y: 200, width: 85, height: 26 } },
      ],
      ms: 190,
    });

    const onClose = vi.fn();
    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={swiggy}
        stepIndex={1}
        lang="ta"
        llmAvailable={false}
        sarvamAvailable={false}
        paired={false}
        onClose={onClose}
      />
    );

    await screen.findByRole("button", { name: "Done" });
    fireEvent.click(screen.getByRole("button", { name: "Close screen help" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    const saved = loadActiveGuide();
    expect(saved).not.toBeNull();
    expect(saved?.guideId).toBe(swiggy.guide_id);
    expect(saved?.stepIndex).toBe(1);
    expect(saved?.lang).toBe("ta");
  });

  it("browser voice fallback with Tanglish ('payment Eppadi seivathu') while app lang is 'en' sends lang 'ta', keeps transcript verbatim, and speaks Tamil reply in 'ta'", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Pay", confidence: 95, box: { x: 40, y: 710, width: 60, height: 36 } },
        { text: "₹205", confidence: 95, box: { x: 105, y: 710, width: 60, height: 36 } },
      ],
      ms: 140,
    });

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "payment Eppadi seivathu",
      confidence: 0.85,
      detectedLang: null,
      source: "browser",
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "'Pay ₹205' பட்டனைத் தட்டுங்கள்",
          reply_lang: "ta",
          target_text: "Pay ₹205",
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
    fireEvent.click(screen.getByRole("button", { name: "Tap the mic to ask" }));

    // Verbatim Tanglish transcript stays on screen (not transliterated).
    expect(
      await screen.findByText("payment Eppadi seivathu")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-preview");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const taWarnings = await screen.findAllByText(
      MESSAGES.paymentButtonWarning.ta
    );
    expect(taWarnings.length).toBeGreaterThanOrEqual(1);

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const reqBody = JSON.parse(String(init.body)) as { lang: string };
    expect(reqBody.lang).toBe("ta");
    expect(speechMocks.speak).toHaveBeenCalledWith(
      MESSAGES.paymentButtonWarning.ta,
      "ta"
    );
  });

  it("does not swallow Tanglish question 'payment mudinjidha?' as a done exit command", async () => {
    ocrMocks.readScreenshot.mockResolvedValue({
      words: [
        { text: "Paid", confidence: 95, box: { x: 40, y: 300, width: 60, height: 32 } },
      ],
      ms: 140,
    });

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          kind: "answer",
          reply_text: "ஆம், கட்டணம் முடிந்துவிட்டது.",
          reply_lang: "ta",
          target_text: null,
          cannot_help: false,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const onClose = vi.fn();
    render(
      <ScreenHelp
        imageBlob={dummyBlob}
        activeGuide={null}
        stepIndex={0}
        lang="en"
        llmAvailable={true}
        sarvamAvailable={false}
        paired={false}
        onClose={onClose}
      />
    );

    await screen.findByText("Ask about this screen");
    fireEvent.click(screen.getByRole("button", { name: "Type instead" }));
    fireEvent.change(
      screen.getByPlaceholderText("Type what you want to do here"),
      { target: { value: "payment mudinjidha?" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "OK" }));

    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByText("payment mudinjidha?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ask BharatByte AI" }));
    await screen.findByTestId("screen-ai-preview");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("ஆம், கட்டணம் முடிந்துவிட்டது.")
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
