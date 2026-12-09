/**
 * Tests for live voice captions:
 * - Redacting interim & final captions inside aria-live="polite"
 * - "Listening..." + live sound-level bar while audio streams
 * - "Heard: ..." + "Edit" prefilling & resending through handleUtterance
 * - Low-confidence (0.5 to 0.75) "Did you say: ...?" prompt with "Yes" and "Say again"
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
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

describe("Live voice captions & confidence flow", () => {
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
        pilotMode: false,
        largerText: false,
      })
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false, llm: false, vision: false }), {
          status: 200,
        })
      )
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("shows redacted interim caption, live audio bar, final 'Heard:' caption, and Edit resend", async () => {
    let resolveListen!: (v: {
      text: string;
      confidence: number;
      detectedLang?: "ta" | "hi" | "en" | null;
    }) => void;

    speechMocks.listenOnce.mockImplementationOnce(
      (
        _lang: string,
        opts?: {
          onInterim?: (t: string) => void;
          onAudioLevel?: (lvl: number) => void;
        }
      ) =>
        new Promise((resolve) => {
          resolveListen = resolve;
          opts?.onAudioLevel?.(0.6);
        })
    );

    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );

    const liveRegion = screen.getByLabelText("Live voice caption");
    expect(liveRegion).toHaveAttribute("aria-live", "polite");

    // Start listening -> shows "Listening..." + sound level progress bar
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(screen.getByText("Listening...")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Microphone sound level" })
    ).toBeInTheDocument();

    // Stream an interim caption containing 6-digit OTP -> digits are redacted in UI
    const lastCallOpts = speechMocks.listenOnce.mock.calls[0]?.[1] as {
      onInterim?: (t: string) => void;
    };
    act(() => {
      lastCallOpts?.onInterim?.("someone asking OTP 482910");
    });

    expect(screen.getByText("someone asking OTP [REDACTED]")).toBeInTheDocument();
    expect(liveRegion.textContent).not.toContain("482910");

    // Finish with high-confidence final transcript -> shows "Heard: ..." + Edit button
    await act(async () => {
      resolveListen({
        text: "chanje addres 1234",
        confidence: 0.92,
        detectedLang: "en",
      });
    });

    expect(screen.getByText("Heard: chanje addres [REDACTED]")).toBeInTheDocument();

    // Click "Edit" -> opens prefilled input, fix typo to "change address", Send -> enters Swiggy guide
    fireEvent.click(screen.getByRole("button", { name: "Edit heard text" }));
    const editInput = screen.getByLabelText("Edit heard text") as HTMLInputElement;
    expect(editInput.value).toBe("chanje addres [REDACTED]");

    fireEvent.change(editInput, { target: { value: "change address" } });
    fireEvent.click(screen.getByRole("button", { name: "Send edited text" }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/Tap the location name at the very top/i).length
      ).toBeGreaterThan(0);
    });
  });

  it("prompts 'Did you say' for 0.5-0.75 confidence and supports 'Say again' and 'Yes'", async () => {
    render(<PracticePage />);
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );

    // 1. Medium-low confidence (0.62) -> pauses for confirmation instead of running immediately
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "change address",
      confidence: 0.62,
      detectedLang: "en",
    });
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(
      await screen.findByText("Did you say: 'change address'?")
    ).toBeInTheDocument();
    expect(speechMocks.speak).not.toHaveBeenCalled();

    // 2. Tap "Say again" -> restarts listening immediately
    speechMocks.listenOnce.mockResolvedValueOnce({
      text: "video call",
      confidence: 0.7,
      detectedLang: "ta",
    });
    fireEvent.click(screen.getByRole("button", { name: "Say again" }));

    expect(
      await screen.findByText("Did you say: 'video call'?")
    ).toBeInTheDocument();
    expect(speechMocks.listenOnce).toHaveBeenCalledTimes(2);
    const liveRegion = screen.getByLabelText("Live voice caption");
    expect(within(liveRegion).getByText("Tamil")).toBeInTheDocument();

    // 3. Tap "Yes" -> processes confirmed phrase through handleUtterance
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));

    await waitFor(() => {
      expect(speechMocks.speak).toHaveBeenCalledWith(
        expect.stringContaining("Open the chat of the person you want to call"),
        "en",
        expect.anything()
      );
    });
  });

  it("shows 'Listening... speak now' in Sarvam mode and ?debug=1 metrics without transcript text", async () => {
    window.history.replaceState({}, "", "/?debug=1");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: true, llm: false, vision: false }), {
          status: 200,
        })
      )
    );

    let resolveListen!: (v: { text: string; confidence: number }) => void;
    speechMocks.listenOnce.mockImplementationOnce(
      (
        _lang: string,
        opts?: {
          onListeningModeChange?: (m: "sarvam" | "browser") => void;
          onAudioLevel?: (lvl: number) => void;
          onDebug?: (info: Record<string, unknown>) => void;
        }
      ) =>
        new Promise((resolve) => {
          resolveListen = resolve;
          opts?.onListeningModeChange?.("sarvam");
          opts?.onAudioLevel?.(0.5);
          opts?.onDebug?.({
            speechMode: "sarvam",
            lastSttStatus: 200,
            recordingDurationMs: 2200,
            speechDetected: true,
            noiseLevel: 0.004,
            threshold: 0.01,
            transcriptLength: 14,
            confidence: 0.9,
          });
        })
    );

    render(<PracticePage />);
    const debugPanel = await screen.findByLabelText("Speech debug panel");

    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));

    expect(
      await screen.findByText("Listening... speak now")
    ).toBeInTheDocument();

    await act(async () => {
      resolveListen({ text: "change address", confidence: 0.9 });
    });

    expect(debugPanel.textContent).toContain("Sarvam");
    expect(debugPanel.textContent).toContain("200");
    expect(debugPanel.textContent).toContain("2200 ms");
    expect(debugPanel.textContent).toContain("0.0040");
    expect(debugPanel.textContent).toContain("0.0100");
    expect(debugPanel.textContent).toContain("14 chars");
    expect(debugPanel.textContent).toContain("0.90");
    expect(debugPanel.textContent).not.toContain("change address");
  });
});
