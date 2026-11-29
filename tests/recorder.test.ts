/**
 * Unit tests for client-side adaptive noise calibrating audio recorder (lib/recorder.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeAdaptiveThreshold,
  recordWithSilenceDetection,
} from "@/lib/recorder";

function stubMediaStreamAndRecorder(trackStop = vi.fn()) {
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
  return trackStop;
}

describe("recordWithSilenceDetection", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("computes adaptive threshold from measured background noise with 0.008 floor", () => {
    expect(computeAdaptiveThreshold(0)).toBe(0.008);
    expect(computeAdaptiveThreshold(0.002)).toBe(0.008);
    expect(computeAdaptiveThreshold(0.02)).toBeCloseTo(0.05, 5);
  });

  it("waits up to 6 seconds for speech to start and marks silent recordings as no_speech", async () => {
    vi.useFakeTimers();
    const trackStop = stubMediaStreamAndRecorder();

    class SilentAudioContext {
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createAnalyser() {
        return {
          fftSize: 2048,
          getByteTimeDomainData(buf: Uint8Array) {
            buf.fill(128);
          },
        };
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", SilentAudioContext);

    const recordPromise = recordWithSilenceDetection();

    // Still listening at 2.4s (does not cut off early before speech starts)
    await vi.advanceTimersByTimeAsync(2400);
    expect(trackStop).not.toHaveBeenCalled();

    // Stops at 6s no-speech timeout
    await vi.advanceTimersByTimeAsync(3700);
    const result = await recordPromise;

    expect(result.hadSpeech).toBe(false);
    expect(result.reason).toBe("no_speech");
    expect(result.speechMs).toBe(0);
    expect(result.threshold).toBe(0.008);
    expect(result.blob).toBeInstanceOf(Blob);
    expect(trackStop).toHaveBeenCalled();
  });

  it("calibrates threshold from noise, requires >=200ms speech, and stops after 1.8s silence", async () => {
    vi.useFakeTimers();
    const trackStop = stubMediaStreamAndRecorder();

    // Calibration: ~0.02 RMS (offset +/- 2.6 ~ offset 3 -> 3/128 = 0.0234)
    // Adaptive threshold = 0.0234 * 2.5 = 0.0586
    // Mid-level hum = offset 4 (~0.0312) should NOT trigger speech;
    // Real speech = offset 12 (~0.0938) WILL trigger speech.
    let currentOffset = 3;

    class AdaptiveAudioContext {
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createAnalyser() {
        return {
          fftSize: 2048,
          getByteTimeDomainData(buf: Uint8Array) {
            buf.fill(128 + currentOffset);
          },
        };
      }
      close() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("AudioContext", AdaptiveAudioContext);

    const recordPromise = recordWithSilenceDetection();

    // First 300ms calibration at offset 3 (noise ~0.0234 -> threshold ~0.0586)
    await vi.advanceTimersByTimeAsync(350);

    // 500ms of sub-threshold background sound (offset 4 -> RMS 0.0312 < 0.0586)
    currentOffset = 4;
    await vi.advanceTimersByTimeAsync(500);
    expect(trackStop).not.toHaveBeenCalled();

    // Real speech for 300ms (offset 12 -> RMS 0.0938 >= 0.0586)
    currentOffset = 12;
    await vi.advanceTimersByTimeAsync(300);
    expect(trackStop).not.toHaveBeenCalled();

    // Silence after speech -> waits 1.8s before stopping
    currentOffset = 0;
    await vi.advanceTimersByTimeAsync(1500);
    expect(trackStop).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(400);
    const result = await recordPromise;

    expect(result.hadSpeech).toBe(true);
    expect(result.reason).toBe("speech");
    expect(result.speechMs).toBeGreaterThanOrEqual(200);
    expect(result.noiseLevel).toBeCloseTo(3 / 128, 3);
    expect(result.threshold).toBeCloseTo((3 / 128) * 2.5, 3);
    expect(result.blob).toBeInstanceOf(Blob);
    expect(trackStop).toHaveBeenCalled();
  });

  it("invokes onPermissionDenied and returns permission_denied when getUserMedia rejects with NotAllowedError", async () => {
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
    const result = await recordWithSilenceDetection({ onPermissionDenied });

    expect(result.blob).toBeNull();
    expect(result.hadSpeech).toBe(false);
    expect(result.reason).toBe("permission_denied");
    expect(onPermissionDenied).toHaveBeenCalledTimes(1);
  });
});
