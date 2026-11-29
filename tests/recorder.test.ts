/**
 * Unit tests for client-side silence-detecting audio recorder (lib/recorder.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordWithSilenceDetection } from "@/lib/recorder";

describe("recordWithSilenceDetection", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("stops automatically after 1.5s of silence using AudioContext AnalyserNode", async () => {
    vi.useFakeTimers();

    const trackStop = vi.fn();
    const fakeStream = {
      getTracks: () => [{ stop: trackStop }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(fakeStream),
      },
    });

    class MockMediaRecorder {
      static isTypeSupported = () => true;
      mimeType = "audio/webm";
      state: "inactive" | "recording" = "inactive";
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["bytes"], { type: "audio/webm" }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", MockMediaRecorder);

    class MockAudioContext {
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createAnalyser() {
        return {
          fftSize: 2048,
          getByteTimeDomainData(buf: Uint8Array) {
            // 128 = complete silence (RMS 0)
            buf.fill(128);
          },
        };
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", MockAudioContext);

    const recordPromise = recordWithSilenceDetection({
      silenceMs: 1500,
      maxDurationMs: 15000,
    });

    // Advance past 700ms min listen + 1500ms silence
    await vi.advanceTimersByTimeAsync(2400);
    const blob = await recordPromise;

    expect(blob).toBeInstanceOf(Blob);
    expect(trackStop).toHaveBeenCalled();
  });

  it("invokes onPermissionDenied and returns null when getUserMedia rejects with NotAllowedError", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi
          .fn()
          .mockRejectedValue(
            Object.assign(new Error("Denied"), { name: "NotAllowedError" })
          ),
      },
    });
    vi.stubGlobal("MediaRecorder", class {});

    const onPermissionDenied = vi.fn();
    const blob = await recordWithSilenceDetection({ onPermissionDenied });

    expect(blob).toBeNull();
    expect(onPermissionDenied).toHaveBeenCalledTimes(1);
  });
});
