/**
 * Client-side audio recorder using MediaRecorder and Web Audio AnalyserNode.
 * Calibrates background noise for 300ms, waits up to 6s for >=200ms of speech,
 * stops after 1.8s of silence once speech starts (15s max), and returns
 * { blob, speechMs, hadSpeech } plus noise/threshold telemetry.
 * Never logs audio data.
 */

import { registerRecorder } from "@/lib/stopAll";

export interface RecordAudioOptions {
  silenceMs?: number;
  maxDurationMs?: number;
  noSpeechTimeoutMs?: number;
  noiseCalibrationMs?: number;
  speechStartMinMs?: number;
  volumeThreshold?: number;
  onPermissionDenied?: () => void;
  onLevel?: (level: number) => void;
}

export interface RecordAudioResult {
  blob: Blob | null;
  speechMs: number;
  hadSpeech: boolean;
  reason:
    | "speech"
    | "no_speech"
    | "aborted"
    | "permission_denied"
    | "unsupported"
    | "error";
  durationMs: number;
  noiseLevel: number;
  threshold: number;
}

const DEFAULT_SILENCE_MS = 1800;
const DEFAULT_MAX_MS = 15000;
const DEFAULT_NO_SPEECH_TIMEOUT_MS = 6000;
const DEFAULT_NOISE_CALIBRATION_MS = 300;
const DEFAULT_SPEECH_START_MIN_MS = 200;
const MIN_SPEECH_THRESHOLD = 0.008;
const NOISE_MULTIPLIER = 2.5;
const POLL_INTERVAL_MS = 100;

/**
 * Computes the speech detection RMS threshold from measured background noise.
 */
export function computeAdaptiveThreshold(noiseLevel: number): number {
  return Math.max(MIN_SPEECH_THRESHOLD, noiseLevel * NOISE_MULTIPLIER);
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    return "";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function computeRmsVolume(analyser: AnalyserNode, buffer: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buffer);
  let sumSquares = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const normalized = (buffer[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / buffer.length);
}

/**
 * Records a single spoken utterance via MediaRecorder with adaptive noise calibration.
 * Waits up to 6s for speech (>=200ms above max(0.008, noise * 2.5)) before applying
 * the 1.8s silence cutoff, up to 15s max. Never logs audio.
 */
export async function recordWithSilenceDetection(
  options: RecordAudioOptions = {}
): Promise<RecordAudioResult> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    return {
      blob: null,
      speechMs: 0,
      hadSpeech: false,
      reason: "unsupported",
      durationMs: 0,
      noiseLevel: 0,
      threshold: options.volumeThreshold ?? MIN_SPEECH_THRESHOLD,
    };
  }

  const silenceMs = options.silenceMs ?? DEFAULT_SILENCE_MS;
  const maxDurationMs = options.maxDurationMs ?? DEFAULT_MAX_MS;
  const noSpeechTimeoutMs =
    options.noSpeechTimeoutMs ?? DEFAULT_NO_SPEECH_TIMEOUT_MS;
  const noiseCalibrationMs =
    options.noiseCalibrationMs ?? DEFAULT_NOISE_CALIBRATION_MS;
  const speechStartMinMs =
    options.speechStartMinMs ?? DEFAULT_SPEECH_START_MIN_MS;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      options.onPermissionDenied?.();
      return {
        blob: null,
        speechMs: 0,
        hadSpeech: false,
        reason: "permission_denied",
        durationMs: 0,
        noiseLevel: 0,
        threshold: options.volumeThreshold ?? MIN_SPEECH_THRESHOLD,
      };
    }
    return {
      blob: null,
      speechMs: 0,
      hadSpeech: false,
      reason: "error",
      durationMs: 0,
      noiseLevel: 0,
      threshold: options.volumeThreshold ?? MIN_SPEECH_THRESHOLD,
    };
  }

  return new Promise((resolve) => {
    const chunks: BlobPart[] = [];
    const mimeType = pickSupportedMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    let audioContext: AudioContext | null = null;
    let pollInterval: ReturnType<typeof setInterval> | null = null;
    let maxTimer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    let unregisterRecorder: (() => void) | null = null;

    const cleanup = () => {
      unregisterRecorder?.();
      unregisterRecorder = null;
      if (pollInterval) clearInterval(pollInterval);
      if (maxTimer) clearTimeout(maxTimer);
      options.onLevel?.(0);
      stream.getTracks().forEach((track) => track.stop());
      if (audioContext) {
        void audioContext.close().catch(() => {});
      }
    };

    const stopRecorder = () => {
      if (recorder.state === "recording") {
        recorder.stop();
      }
    };

    const startedAt = Date.now();
    let lastTickAt = startedAt;
    let lastSoundAt = startedAt;
    let noiseSum = 0;
    let noiseSamples = 0;
    let noiseLevel = 0;
    let calibrated = false;
    let threshold = options.volumeThreshold ?? MIN_SPEECH_THRESHOLD;
    let speechMs = 0;
    let speechStarted = false;
    let hasAnalyser = false;

    const abortRecording = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        blob: null,
        speechMs: 0,
        hadSpeech: false,
        reason: "aborted",
        durationMs: Math.max(0, Date.now() - startedAt),
        noiseLevel,
        threshold,
      });
    };

    unregisterRecorder = registerRecorder({
      recorder,
      stream,
      cleanup: abortRecording,
    });

    // Set up AnalyserNode adaptive noise calibration & silence detector if available.
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        audioContext = new AudioCtx();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);
        hasAnalyser = true;

        const buffer = new Uint8Array(analyser.fftSize);
        pollInterval = setInterval(() => {
          const now = Date.now();
          const elapsed = now - startedAt;
          const delta = Math.max(0, now - lastTickAt);
          lastTickAt = now;

          const rms = computeRmsVolume(analyser, buffer);
          options.onLevel?.(Math.min(1, rms / 0.15));

          if (!calibrated) {
            noiseSum += rms;
            noiseSamples += 1;
            if (elapsed >= noiseCalibrationMs) {
              noiseLevel = noiseSamples > 0 ? noiseSum / noiseSamples : rms;
              threshold =
                options.volumeThreshold ?? computeAdaptiveThreshold(noiseLevel);
              calibrated = true;
              lastSoundAt = now;
            }
            return;
          }

          if (rms >= threshold) {
            speechMs += delta;
            lastSoundAt = now;
            if (!speechStarted && speechMs >= speechStartMinMs) {
              speechStarted = true;
            }
          } else if (!speechStarted) {
            if (elapsed >= noSpeechTimeoutMs) {
              stopRecorder();
            }
          } else if (now - lastSoundAt >= silenceMs) {
            stopRecorder();
          }
        }, POLL_INTERVAL_MS);
      }
    } catch {
      hasAnalyser = false;
      // Fall back to maxDurationMs timer if AudioContext is unavailable.
    }

    maxTimer = setTimeout(stopRecorder, maxDurationMs);

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        blob: null,
        speechMs: 0,
        hadSpeech: false,
        reason: "error",
        durationMs: Math.max(0, Date.now() - startedAt),
        noiseLevel,
        threshold,
      });
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const durationMs = Math.max(0, Date.now() - startedAt);
      const blob =
        chunks.length > 0
          ? new Blob(chunks, { type: recorder.mimeType || "audio/webm" })
          : null;
      const hadSpeech = hasAnalyser ? speechStarted : blob !== null;

      resolve({
        blob,
        speechMs,
        hadSpeech,
        reason: hadSpeech ? "speech" : "no_speech",
        durationMs,
        noiseLevel,
        threshold,
      });
    };

    recorder.start();
  });
}
