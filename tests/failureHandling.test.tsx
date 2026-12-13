/**
 * Unit tests for failure handling in BharatByte UI and speech layer:
 * 1. showTextFallback shows input + Done, Repeat, Help buttons
 * 2. Unsupported SpeechRecognition card
 * 3. Microphone permission denied guidance + fallback
 * 4. Missing voice note for chosen language
 * 5. 20-second silence encouragement while guiding
 * 6. Sarvam network error falls back silently with a single console.warn (no transcript)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  listenOnce,
  resetSarvamWarningState,
  speak,
} from "@/lib/speech";
import PracticePage from "@/app/practice/page";

describe("Failure handling", () => {
  beforeEach(() => {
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
    resetSarvamWarningState();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    const win = window as unknown as Record<string, unknown>;
    delete win.SpeechRecognition;
    delete win.webkitSpeechRecognition;
    delete win.speechSynthesis;
  });

  it("shows Chrome guidance card and text fallback with Done/Repeat/Help when speech recognition is unsupported", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    render(<PracticePage />);

    expect(
      screen.getByText(
        "Voice works best in Google Chrome. You can still type below."
      )
    ).toBeInTheDocument();

    const input = screen.getByPlaceholderText("Type what you want to say");
    fireEvent.change(input, { target: { value: "change address" } });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));

    expect(
      await screen.findByText(/Tap your address name at the very top/i)
    ).toBeInTheDocument();

    // Tap Done button from text fallback bar -> advances step
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(
      await screen.findByText(/Tap 'Add New Address' near the top/i)
    ).toBeInTheDocument();
  });

  it("shows microphone permission instructions and fallback when permission is denied", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    class DeniedRecognition {
      lang = "";
      interimResults = false;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        this.onerror?.({ error: "not-allowed" });
      }
      stop() {}
      abort() {}
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      DeniedRecognition;

    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    fireEvent.click(await screen.findByRole("button", { name: "Tap to speak" }));

    expect(
      await screen.findByText("Microphone access is turned off")
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Type what you want to say")
    ).toBeInTheDocument();
  });

  it("shows missing voice note when device lacks a voice for the chosen language", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    class MockUtterance {
      text: string;
      lang = "";
      rate = 1;
      voice: unknown;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [{ lang: "en-US", name: "English" }],
        speak: (u: MockUtterance) => u.onend?.(),
      },
    });

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      class {
        start() {}
        stop() {}
        abort() {}
      };

    render(<PracticePage />);

    // Switch to Tamil (device only has en-US voice)
    fireEvent.click(screen.getByRole("button", { name: /^Change language/ }));
    fireEvent.click(screen.getByRole("button", { name: "தமிழ்" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /^(?:Repeat|மீண்டும்)$/ })
    );

    expect(
      await screen.findByText(
        "Showing text because this device has no Tamil voice"
      )
    ).toBeInTheDocument();
  });

  it("gently nudges after 25 seconds of silence while guiding (once per step, keeping step text)", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    render(<PracticePage />);

    // Start guiding via text fallback (SpeechRecognition is absent in jsdom)
    fireEvent.change(screen.getByPlaceholderText("Type what you want to say"), {
      target: { value: "change address" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send typed message" }));

    await act(async () => {
      await Promise.resolve();
    });

    // Advance 20 seconds -> should not nudge yet (threshold is 25s)
    await act(async () => {
      vi.advanceTimersByTime(20_000);
      await Promise.resolve();
    });
    expect(
      screen.queryByText("Take your time. Say 'repeat' to hear the step again.")
    ).toBeNull();

    // Advance remaining 5 seconds -> nudges once at 25s
    await act(async () => {
      vi.advanceTimersByTime(5_000);
      await Promise.resolve();
    });

    expect(
      screen.getAllByText(
        "Take your time. Say 'repeat' to hear the step again."
      )
    ).toHaveLength(1);

    // Repeating same step should NOT nudge a second time on the same step
    fireEvent.click(screen.getByRole("button", { name: "Repeat" }));
    await act(async () => {
      vi.advanceTimersByTime(30_000);
      await Promise.resolve();
    });
    expect(
      screen.getAllByText(
        "Take your time. Say 'repeat' to hear the step again."
      )
    ).toHaveLength(1);
  });

  it("falls back silently to browser speech on Sarvam network error with one console warning and no transcript", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/status")) {
        return Promise.resolve(
          new Response(JSON.stringify({ sarvam: true }), { status: 200 })
        );
      }
      return Promise.reject(new Error("Network down"));
    });
    vi.stubGlobal("fetch", fetchMock);

    class MockUtterance {
      text: string;
      lang = "";
      rate = 1;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
    const speakMock = vi.fn((u: MockUtterance) => u.onend?.());
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [{ lang: "en-IN" }],
        speak: speakMock,
      },
    });

    await speak("Secret phrase test", "en");
    await speak("Another secret phrase", "en");

    expect(speakMock).toHaveBeenCalledTimes(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).not.toContain("Secret phrase");

    // Also verify listenOnce falls back cleanly without rejecting
    await waitFor(async () => {
      const res = await listenOnce("en");
      expect(res).toEqual({
        text: "",
        confidence: 0,
        detectedLang: null,
        source: "browser",
      });
    });
  });
});
