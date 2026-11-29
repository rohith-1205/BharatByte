/**
 * Unit tests for client-side speech wrapper (lib/speech.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { isRecognitionSupported, listenOnce, speak } from "@/lib/speech";

describe("lib/speech", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    const win = window as unknown as Record<string, unknown>;
    delete win.SpeechRecognition;
    delete win.webkitSpeechRecognition;
  });

  it("detects SpeechRecognition support accurately", () => {
    expect(isRecognitionSupported()).toBe(false);

    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition =
      class {};
    expect(isRecognitionSupported()).toBe(true);
  });

  it("listenOnce maps language codes, disables interimResults, and resolves on result or error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ sarvam: false }), { status: 200 })
      )
    );

    let capturedLang = "";
    let capturedInterim = true;

    class MockRecognition {
      lang = "";
      interimResults = true;
      maxAlternatives = 1;
      continuous = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;

      start() {
        capturedLang = this.lang;
        capturedInterim = this.interimResults;
        this.onresult?.({
          results: {
            length: 1,
            0: {
              0: { transcript: "ஆச்சு", confidence: 0.91 },
            },
          },
        });
      }
      stop() {}
      abort() {}
    }

    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition =
      MockRecognition;

    const result = await listenOnce("ta");
    expect(capturedLang).toBe("ta-IN");
    expect(capturedInterim).toBe(false);
    expect(result).toEqual({ text: "ஆச்சு", confidence: 0.91 });

    // Error handling: no-speech resolves cleanly with empty text & 0 confidence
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

  it("speak cancels active speech, uses rate 0.85, selects matching voice, and falls back when Sarvam TTS fails", async () => {
    // Sarvam says true, then /api/tts returns 500 -> falls back to speechSynthesis
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ sarvam: true }), { status: 200 })
      )
      .mockResolvedValueOnce(new Response("error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    const cancelMock = vi.fn();
    let spokenUtterance: {
      rate?: number;
      lang?: string;
      voice?: { lang: string };
    } | null = null;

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
        cancel: cancelMock,
        getVoices: () => [{ lang: "ta-IN", name: "Tamil Voice" }],
        speak: (u: MockUtterance) => {
          spokenUtterance = u;
          u.onend?.();
        },
      },
    });

    await speak("திரும்ப சொல்லு", "ta");

    expect(cancelMock).toHaveBeenCalled();
    expect(spokenUtterance).not.toBeNull();
    expect(spokenUtterance!.rate).toBe(0.85);
    expect(spokenUtterance!.lang).toBe("ta-IN");
    expect(spokenUtterance!.voice?.lang).toBe("ta-IN");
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
