/**
 * Unit tests for client-side speech wrapper (lib/speech.ts),
 * including Sarvam key-missing, 502, timeout, and 2-failure session fallback.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isRecognitionSupported,
  isSarvamDisabledForSession,
  listenOnce,
  resetSarvamWarningState,
  speak,
} from "@/lib/speech";

describe("lib/speech", () => {
  beforeEach(() => {
    resetSarvamWarningState();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    const win = window as unknown as Record<string, unknown>;
    delete win.SpeechRecognition;
    delete win.webkitSpeechRecognition;
    delete win.speechSynthesis;
  });

  it("detects SpeechRecognition support accurately", () => {
    expect(isRecognitionSupported()).toBe(false);

    (
      window as unknown as { webkitSpeechRecognition: unknown }
    ).webkitSpeechRecognition = class {};
    expect(isRecognitionSupported()).toBe(true);
  });

  it("listenOnce maps language codes, enables interimResults, redacts interim/final text, and resolves on result or error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    let capturedLang = "";
    let capturedInterim = false;
    const interimSeen: string[] = [];

    class MockRecognition {
      lang = "";
      interimResults = false;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;

      start() {
        capturedLang = this.lang;
        capturedInterim = this.interimResults;
        // Emit interim with digits -> redacted before callback
        this.onresult?.({
          results: {
            length: 1,
            0: {
              isFinal: false,
              0: { transcript: "OTP 482910" },
            },
          },
        });
        // Emit final with digits -> redacted before resolve
        this.onresult?.({
          results: {
            length: 1,
            0: {
              isFinal: true,
              0: { transcript: "ஆச்சு 482910", confidence: 0.91 },
            },
          },
        });
      }
      stop() {}
      abort() {}
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      MockRecognition;

    const result = await listenOnce("ta", {
      onInterim: (text) => interimSeen.push(text),
    });
    expect(capturedLang).toBe("ta-IN");
    expect(capturedInterim).toBe(true);
    expect(interimSeen).toEqual(["OTP [REDACTED]"]);
    expect(result).toEqual({ text: "ஆச்சு [REDACTED]", confidence: 0.91 });

    class ErrorRecognition extends MockRecognition {
      start() {
        this.onerror?.({ error: "no-speech" });
      }
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      ErrorRecognition;

    const errResult = await listenOnce("hi");
    expect(errResult).toEqual({ text: "", confidence: 0 });
  });

  it("falls back to browser on 502 and switches to browser for the rest of the session after 2 failures", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/status")) {
        return Promise.resolve(
          new Response(JSON.stringify({ sarvam: true }), { status: 200 })
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ error: "bad gateway" }), { status: 502 })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const speakMock = vi.fn((u: { onend?: (() => void) | null }) =>
      u.onend?.()
    );
    class MockUtterance {
      text: string;
      lang = "";
      rate = 1;
      voice: { lang: string } | undefined;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel: vi.fn(),
        getVoices: () => [{ lang: "ta-IN", name: "Tamil Voice" }],
        speak: speakMock,
      },
    });

    const onSessionFallback = vi.fn();

    // 1st failure -> falls back for this turn, session fallback not triggered yet
    await speak("திரும்ப சொல்லு", "ta", { onSarvamSessionFallback: onSessionFallback });
    expect(isSarvamDisabledForSession()).toBe(false);
    expect(onSessionFallback).not.toHaveBeenCalled();

    // 2nd failure in a row -> disables Sarvam for the rest of the session
    await speak("திரும்ப சொல்லு", "ta", { onSarvamSessionFallback: onSessionFallback });
    expect(isSarvamDisabledForSession()).toBe(true);
    expect(onSessionFallback).toHaveBeenCalledTimes(1);

    // 3rd call skips /api/status and /api/tts completely
    const callsBeforeThird = fetchMock.mock.calls.length;
    await speak("ஆச்சு", "ta", { onSarvamSessionFallback: onSessionFallback });
    expect(fetchMock.mock.calls.length).toBe(callsBeforeThird);
    expect(speakMock).toHaveBeenCalledTimes(3);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it("falls back cleanly when /api/tts times out (AbortError)", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/api/status")) {
        return Promise.resolve(
          new Response(JSON.stringify({ sarvam: true }), { status: 200 })
        );
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    class MockUtterance {
      text: string;
      onend: (() => void) | null = null;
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

    const p = speak("Tap Add address", "en");
    await vi.advanceTimersByTimeAsync(9500);
    await p;

    expect(speakMock).toHaveBeenCalledTimes(1);
  });

  it("speak resolves cleanly even when no voice or speechSynthesis exists", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );
    const win = window as unknown as Record<string, unknown>;
    delete win.speechSynthesis;

    await expect(speak("Hello", "en")).resolves.toBeUndefined();
  });
});
