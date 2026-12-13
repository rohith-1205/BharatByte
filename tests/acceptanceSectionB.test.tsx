/**
 * Acceptance tests completing Section B coverage (B1, B2, B7):
 * language picker switching & persistence + English subtitle on "/",
 * generic idle prompts in en/ta/hi with zero app names, and Settings
 * switching from "Voice: Sarvam" to "Voice: browser" on session fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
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

vi.mock("@/lib/speech", () => speechMocks);

import HomePage from "@/app/page";
import { uberBookRideGuide } from "@/lib/guides";

function stubStatus(sarvam: boolean) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: RequestInfo | URL) => {
      const target = String(url);
      if (target === "/api/status") {
        return Promise.resolve(
          new Response(
            JSON.stringify({ sarvam, llm: false, vision: false }),
            { status: 200 }
          )
        );
      }
      if (target === "/api/elder/me") {
        return Promise.resolve(new Response("{}", { status: 401 }));
      }
      return Promise.resolve(new Response("{}", { status: 200 }));
    })
  );
}

describe("Section B acceptance checks", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      "bharatbyte_prefs_v1",
      JSON.stringify({ lang: "en", onboarded: true })
    );
    vi.clearAllMocks();
    speechMocks.isRecognitionSupported.mockReturnValue(true);
    speechMocks.speak.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("B1 & B2: language picker saves ta/hi, updates idle prompt without app names, and shows English subtitle", async () => {
    stubStatus(false);
    render(<HomePage />);

    // English idle prompt names no app
    expect(
      screen.getByText("Tap the mic and tell me what you need help with.")
    ).toBeInTheDocument();

    // Switch to Tamil
    fireEvent.click(screen.getByRole("button", { name: /^Change language/ }));
    fireEvent.click(screen.getByRole("button", { name: "தமிழ்" }));
    expect(
      await screen.findByText(
        "மைக்கைத் தட்டி, உங்களுக்கு என்ன உதவி வேண்டும் என்று சொல்லுங்கள்."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText("Tap the mic and tell me what you need help with.")
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("bharatbyte_prefs_v1")!).lang).toBe(
      "ta"
    );

    // Switch to Hindi and start a guide to confirm speech runs in Hindi with English subtitle
    fireEvent.click(
      screen.getByRole("button", {
        name: /^(?:Change language|மொழியை மாற்று|भाषा बदलें)/,
      })
    );
    fireEvent.click(screen.getByRole("button", { name: "हिन्दी" }));
    expect(
      await screen.findByText(
        "माइक दबाएँ और बताइए आपको किस काम में मदद चाहिए।"
      )
    ).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("bharatbyte_prefs_v1")!).lang).toBe(
      "hi"
    );
    expect(document.body.textContent).not.toMatch(/Swiggy|WhatsApp|Uber/i);

    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "ऑटो बुक करना है",
      confidence: 0.92,
    });
    fireEvent.click(screen.getByRole("button", { name: "बोलने के लिए टैप करें" }));
    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        expect.any(String),
        "hi",
        expect.anything()
      );
    });
    // Wait for the first Hindi step itself; speak() may fire before it renders.
    expect(
      await screen.findByText(uberBookRideGuide.steps[0].instruction_text.hi)
    ).toBeInTheDocument();
    expect(
      await screen.findByText(uberBookRideGuide.steps[0].instruction_text.en)
    ).toBeInTheDocument();
  });

  it("B7: Settings shows 'Voice: Sarvam' initially when configured and switches to 'Voice: browser' after Sarvam fails", async () => {
    stubStatus(true);
    render(<HomePage />);

    // Wait for /api/status to mark Sarvam enabled
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(await screen.findByText("Voice: Sarvam")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close settings" }));

    // Simulate Sarvam failing twice in session -> triggers onSarvamSessionFallback
    speechMocks.listenOnce.mockImplementationOnce(
      async (
        _lang: string,
        opts?: { onSarvamSessionFallback?: () => void }
      ) => {
        opts?.onSarvamSessionFallback?.();
        return { text: "help", confidence: 0.9 };
      }
    );

    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(speechMocks.listenOnce).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    expect(await screen.findByText("Voice: browser")).toBeInTheDocument();
  });
});
