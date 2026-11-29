/**
 * Client-side audio recorder using MediaRecorder and Web Audio AnalyserNode.
 * Records until 1.5 seconds of silence (below volume threshold) or 15 seconds max.
 * Never logs audio data.
 */

export interface RecordAudioOptions {
  silenceMs?: number;
  maxDurationMs?: number;
  volumeThreshold?: number;
  onPermissionDenied?: () => void;
  onLevel?: (level: number) => void;
}

const DEFAULT_SILENCE_MS = 1500;
const DEFAULT_MAX_MS = 15000;
const DEFAULT_VOLUME_THRESHOLD = 0.015;
const MIN_LISTEN_BEFORE_SILENCE_MS = 700;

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
 * Records a single spoken utterance via MediaRecorder, stopping automatically
 * after 1.5s of silence (via AudioContext AnalyserNode) or 15s max.
 * Returns null if recording is unsupported or permission is denied.
 */
export async function recordWithSilenceDetection(
  options: RecordAudioOptions = {}
): Promise<Blob | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    return null;
  }

  const silenceMs = options.silenceMs ?? DEFAULT_SILENCE_MS;
  const maxDurationMs = options.maxDurationMs ?? DEFAULT_MAX_MS;
  const volumeThreshold = options.volumeThreshold ?? DEFAULT_VOLUME_THRESHOLD;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "NotAllowedError" || name === "PermissionDeniedError") {
      options.onPermissionDenied?.();
    }
    return null;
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

    const cleanup = () => {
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
    let lastSoundAt = startedAt;

    // Set up AnalyserNode silence detector if Web Audio API is available.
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

        const buffer = new Uint8Array(analyser.fftSize);
        pollInterval = setInterval(() => {
          const now = Date.now();
          const rms = computeRmsVolume(analyser, buffer);
          options.onLevel?.(Math.min(1, rms / 0.15));
          if (rms >= volumeThreshold) {
            lastSoundAt = now;
          } else if (
            now - startedAt >= MIN_LISTEN_BEFORE_SILENCE_MS &&
            now - lastSoundAt >= silenceMs
          ) {
            stopRecorder();
          }
        }, 100);
      }
    } catch {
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
      resolve(null);
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
    };

    recorder.start();
  });
}
