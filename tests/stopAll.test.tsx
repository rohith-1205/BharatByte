/**
 * Tests for audio/speech/recorder/demo lifecycle teardown (lib/stopAll.ts + HomePage):
 * - Calling speak() twice cancels the first and leaves only the latest utterance
 * - pagehide, beforeunload, and visibilitychange (hidden) invoke stopAllAudio()
 * - Demo timers & playback stop when the page becomes hidden
 * - Listening never restarts automatically after a reply; 2 failures show text fallback silently
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  listenOnce,
  resetSarvamWarningState,
  speak,
} from "@/lib/speech";
import * as stopAllMod from "@/lib/stopAll";
import HomePage from "@/app/page";

describe("Audio & lifecycle cleanup (stopAllAudio)", () => {
  beforeEach(() => {
    resetSarvamWarningState();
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
  });

  afterEach(() => {
    stopAllMod.stopAllAudio();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    window.localStorage.clear();
    const win = window as unknown as Record<string, unknown>;
    delete win.SpeechRecognition;
    delete win.webkitSpeechRecognition;
    delete win.speechSynthesis;
  });

  it("calling speak() twice cancels earlier speech and speaks only the latest utterance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    const cancelMock = vi.fn();
    const spokenTexts: string[] = [];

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
        cancel: cancelMock,
        getVoices: () => [{ lang: "en-IN" }],
        speak: (u: MockUtterance) => {
          spokenTexts.push(u.text);
          // Finish asynchronously unless superseded
          setTimeout(() => u.onend?.(), 20);
        },
      },
    });

    const p1 = speak("First old instruction", "en");
    const p2 = speak("Second latest instruction", "en");
    await Promise.all([p1, p2]);

    expect(cancelMock).toHaveBeenCalled();
    expect(spokenTexts).toEqual(["Second latest instruction"]);
  });

  it("stops HTMLAudioElement, revokes object URLs, aborts SpeechRecognition, and stops MediaRecorder tracks", () => {
    const pause = vi.fn();
    const removeAttribute = vi.fn();
    const fakeAudio = {
      pause,
      currentTime: 5,
      src: "blob:http://localhost/audio-1",
      onended: vi.fn(),
      onerror: vi.fn(),
      removeAttribute,
    } as unknown as HTMLAudioElement;

    const origRevoke = (URL as unknown as { revokeObjectURL?: unknown })
      .revokeObjectURL;
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeSpy,
    });

    const abortRec = vi.fn();
    const stopRec = vi.fn();
    const stopTrack = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    stopAllMod.registerAudioElement(fakeAudio, "blob:http://localhost/audio-1");
    stopAllMod.registerRecognition({ abort: abortRec });
    stopAllMod.registerRecorder({
      recorder: { state: "recording", stop: stopRec },
      stream: fakeStream,
    });

    stopAllMod.stopAllAudio();

    expect(pause).toHaveBeenCalledTimes(1);
    expect(fakeAudio.currentTime).toBe(0);
    expect(revokeSpy).toHaveBeenCalledWith("blob:http://localhost/audio-1");
    expect(abortRec).toHaveBeenCalledTimes(1);
    expect(stopRec).toHaveBeenCalledTimes(1);
    expect(stopTrack).toHaveBeenCalledTimes(1);

    if (origRevoke === undefined) {
      delete (URL as unknown as Record<string, unknown>).revokeObjectURL;
    } else {
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: origRevoke,
      });
    }
  });

  it("calls stopAllAudio() on pagehide and visibilitychange, and clears demo timers when hidden", async () => {
    vi.useFakeTimers();
    const stopAllSpy = vi.spyOn(stopAllMod, "stopAllAudio");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    render(<HomePage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Trigger pagehide -> invokes stopAllAudio
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(stopAllSpy).toHaveBeenCalled();
    const countAfterPageHide = stopAllSpy.mock.calls.length;

    // Start demo scenario 4 (Scam) which schedules a 2.5s timer for utterance 2 ("help me")
    fireEvent.click(screen.getByRole("button", { name: "Try demo" }));
    fireEvent.click(screen.getByRole("button", { name: "4. Scam" }));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(
      screen.getByRole("alert", { name: "Safety warning card" })
    ).toBeInTheDocument();

    // Hide the document -> triggers visibilitychange -> stopAllAudio cancels demo & clears timers
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(stopAllSpy.mock.calls.length).toBeGreaterThan(countAfterPageHide);

    // Advance past 2500ms demo pause -> second utterance must NEVER run
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.queryByText("help me")).not.toBeInTheDocument();

    // Restore visibilityState
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });

  it("never restarts listening automatically after a reply and stops silently with text fallback after 2 failed attempts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    const startSpy = vi.fn();
    const speakMock = vi.fn((u: { onend?: (() => void) | null }) =>
      u.onend?.()
    );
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
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [{ lang: "en-IN" }],
        speak: speakMock,
      },
    });

    class ManualRecognition {
      lang = "";
      interimResults = false;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        startSpy();
        // Low-confidence / empty result simulates failed attempt
        this.onend?.();
      }
      stop() {}
      abort() {}
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      ManualRecognition;

    render(<HomePage />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Open BharatByte voice helper" })
    );

    // Attempt 1 (user taps mic once) -> fails -> speaks retry once, does NOT auto-listen again
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    await waitFor(() => expect(speakMock).toHaveBeenCalledTimes(1));
    expect(startSpy).toHaveBeenCalledTimes(1);

    // Attempt 2 (user taps mic a second time) -> 2 failures -> shows text box + Done/Repeat/Help WITHOUT speaking again
    fireEvent.click(screen.getByRole("button", { name: "Tap to speak" }));
    expect(
      await screen.findByPlaceholderText("Type what you want to say")
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Repeat" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Help" })).toBeInTheDocument();

    // Still only 1 spoken retry (2nd failure stopped without speaking again) and no extra mic start
    expect(speakMock).toHaveBeenCalledTimes(1);
    expect(startSpy).toHaveBeenCalledTimes(2);
    expect(typeof listenOnce).toBe("function");
  });
});
