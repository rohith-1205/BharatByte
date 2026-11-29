/**
 * Unit tests for pre-generated demo audio hashing, manifest playback fallback,
 * and demo reply line collection.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  demoAudioHash,
  playDemoAudioIfPresent,
  resetDemoManifestCache,
} from "@/lib/demoAudio";
import {
  resetSarvamWarningState,
  speak,
} from "@/lib/speech";
import { collectDemoReplyLines } from "@/scripts/generate-demo-audio";

describe("Pre-generated demo audio", () => {
  beforeEach(() => {
    resetDemoManifestCache();
    resetSarvamWarningState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    const win = window as unknown as Record<string, unknown>;
    delete win.speechSynthesis;
  });

  it("produces stable hashes and collects demo reply lines across ta, hi, and en", () => {
    const h1 = demoAudioHash("Tap Add address", "en");
    const h2 = demoAudioHash("Tap Add address", "en");
    const hTa = demoAudioHash("Tap Add address", "ta");

    expect(h1).toBe(h2);
    expect(h1).toHaveLength(16);
    expect(h1).not.toBe(hTa);

    const lines = collectDemoReplyLines();
    expect(lines.some((l) => l.lang === "ta")).toBe(true);
    expect(lines.some((l) => l.lang === "hi")).toBe(true);
    expect(lines.some((l) => l.lang === "en")).toBe(true);
    expect(lines.length).toBeGreaterThanOrEqual(40);
  });

  it("plays manifest audio file when hash exists in manifest.json", async () => {
    const text = "Well done! You did it yourself.";
    const hash = demoAudioHash(text, "en");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ [hash]: `/demo/audio/en/${hash}.wav` }),
          { status: 200 }
        )
      )
    );

    let playedSrc = "";
    class MockAudio {
      src: string;
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(src: string) {
        this.src = src;
      }
      play() {
        playedSrc = this.src;
        this.onended?.();
        return Promise.resolve();
      }
      pause() {}
      currentTime = 0;
    }
    vi.stubGlobal("Audio", MockAudio);

    const played = await playDemoAudioIfPresent(text, "en");
    expect(played).toBe(true);
    expect(playedSrc).toBe(`/demo/audio/en/${hash}.wav`);
  });

  it("falls back to normal speech path when hash is missing from manifest", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("manifest.json")) {
          return Promise.resolve(new Response("{}", { status: 200 }));
        }
        return Promise.resolve(
          new Response(JSON.stringify({ sarvam: false }), { status: 200 })
        );
      })
    );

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

    await speak("Line not in manifest", "en", { preferDemoAudio: true });
    expect(speakMock).toHaveBeenCalledTimes(1);
  });
});
