/**
 * Client-side speech input (STT) and output (TTS) wrapper.
 * Automatically picks Sarvam (/api/stt, /api/tts) when /api/status says sarvam is true,
 * falling back to browser Web Speech API on single errors. If Sarvam fails twice in a row,
 * switches to browser voice for the rest of the session and triggers the UI notice callback.
 * Never logs raw transcripts or audio anywhere.
 */
import {
  playDemoAudioIfPresent,
  stopDemoAudio,
} from "@/lib/demoAudio";
import { recordWithSilenceDetection } from "@/lib/recorder";
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

export const SPEECH_LOCALE_MAP: Record<Lang, string> = {
  ta: "ta-IN",
  hi: "hi-IN",
  en: "en-IN",
};

const CLIENT_SARVAM_TIMEOUT_MS = 9000;

export interface SpeechDebugInfo {
  speechMode: "sarvam" | "browser";
  lastSttStatus: number | null;
  recordingDurationMs: number | null;
  speechDetected: boolean | null;
  noiseLevel: number | null;
  threshold: number | null;
  transcriptLength: number;
  confidence: number;
}

export interface ListenOptions {
  onPermissionDenied?: () => void;
  onSarvamSessionFallback?: () => void;
  onInterim?: (text: string) => void;
  onAudioLevel?: (level: number) => void;
  onListeningModeChange?: (mode: "sarvam" | "browser") => void;
  onStatusMessage?: (message: string) => void;
  onDebug?: (info: Partial<SpeechDebugInfo>) => void;
}

export interface SpeakOptions {
  onMissingVoice?: () => void;
  onSarvamSessionFallback?: () => void;
  preferDemoAudio?: boolean;
}

export interface ListenResult {
  text: string;
  confidence: number;
  detectedLang?: Lang | null;
  reason?: "no_speech";
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
  isFinal?: boolean;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: SpeechRecognitionResultLike;
    length: number;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

let activeAudioElement: HTMLAudioElement | null = null;
let activeRecognition: BrowserSpeechRecognition | null = null;
let hasWarnedSarvamFallback = false;
let consecutiveSarvamFailures = 0;
let sarvamDisabledForSession = false;

function warnSarvamFallbackOnce(): void {
  if (hasWarnedSarvamFallback) return;
  hasWarnedSarvamFallback = true;
  console.warn(
    "Sarvam speech route unavailable; falling back to browser voice."
  );
}

function recordSarvamSuccess(): void {
  consecutiveSarvamFailures = 0;
}

function recordSarvamFailure(onSessionFallback?: () => void): void {
  warnSarvamFallbackOnce();
  consecutiveSarvamFailures += 1;
  if (consecutiveSarvamFailures >= 2) {
    sarvamDisabledForSession = true;
    onSessionFallback?.();
  }
}

/**
 * Returns true if Sarvam has been disabled for this session after 2 consecutive failures.
 */
export function isSarvamDisabledForSession(): boolean {
  return sarvamDisabledForSession;
}

/**
 * Resets Sarvam failure/warning state (intended for unit tests).
 */
export function resetSarvamWarningState(): void {
  hasWarnedSarvamFallback = false;
  consecutiveSarvamFailures = 0;
  sarvamDisabledForSession = false;
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/**
 * Checks whether the browser supports Web Speech Recognition.
 */
export function isRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

async function isSarvamAvailable(): Promise<boolean> {
  if (sarvamDisabledForSession) return false;

  try {
    const response = await fetch("/api/status");
    if (!response.ok) return false;
    const data = (await response.json()) as { sarvam?: boolean };
    return Boolean(data.sarvam);
  } catch {
    return false;
  }
}

async function listenWithBrowser(
  lang: Lang,
  options?: ListenOptions
): Promise<ListenResult> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options?.onDebug?.({
      speechMode: "browser",
      transcriptLength: 0,
      confidence: 0,
    });
    return { text: "", confidence: 0 };
  }

  return new Promise((resolve) => {
    let settled = false;
    let lastSafeInterim = "";
    const finish = (text: string, confidence: number) => {
      if (settled) return;
      settled = true;
      options?.onDebug?.({
        speechMode: "browser",
        transcriptLength: text.length,
        confidence,
      });
      resolve({ text, confidence });
    };

    try {
      const recognition = new Ctor();
      activeRecognition = recognition;
      recognition.lang = SPEECH_LOCALE_MAP[lang];
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const len = event.results?.length ?? 0;
        if (len === 0) return;

        let combinedRaw = "";
        let lastAlt: SpeechRecognitionAlternativeLike | undefined;
        let isFinal = true;

        for (let i = 0; i < len; i += 1) {
          const item = event.results[i];
          const alt = item?.[0];
          if (typeof alt?.transcript === "string") {
            combinedRaw = combinedRaw
              ? `${combinedRaw} ${alt.transcript}`
              : alt.transcript;
            lastAlt = alt;
          }
          if (item?.isFinal === false) {
            isFinal = false;
          }
        }

        const safeText = redact(combinedRaw).trim();
        if (!isFinal) {
          if (safeText) {
            lastSafeInterim = safeText;
            options?.onInterim?.(safeText);
          }
          return;
        }

        if (activeRecognition === recognition) activeRecognition = null;
        const conf =
          typeof lastAlt?.confidence === "number" && lastAlt.confidence > 0
            ? lastAlt.confidence
            : safeText
              ? 0.85
              : 0;
        finish(safeText, conf);
      };

      recognition.onerror = (event) => {
        if (activeRecognition === recognition) activeRecognition = null;
        if (
          event?.error === "not-allowed" ||
          event?.error === "service-not-allowed"
        ) {
          options?.onPermissionDenied?.();
        }
        finish("", 0);
      };

      recognition.onend = () => {
        if (activeRecognition === recognition) activeRecognition = null;
        if (lastSafeInterim) {
          finish(lastSafeInterim, 0.85);
          return;
        }
        finish("", 0);
      };

      recognition.start();
    } catch {
      finish("", 0);
    }
  });
}

function pickAudioFilename(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes("wav")) return "speech.wav";
  if (lower.includes("ogg")) return "speech.ogg";
  if (lower.includes("mp4")) return "speech.mp4";
  return "speech.webm";
}

async function listenWithSarvam(
  options?: ListenOptions
): Promise<ListenResult | null> {
  let permissionDenied = false;
  const recording = await recordWithSilenceDetection({
    onPermissionDenied: () => {
      permissionDenied = true;
      options?.onPermissionDenied?.();
    },
    onLevel: options?.onAudioLevel,
  });

  if (permissionDenied || recording.reason === "permission_denied") {
    options?.onDebug?.({
      speechMode: "sarvam",
      lastSttStatus: null,
      recordingDurationMs: recording.durationMs,
      speechDetected: false,
      noiseLevel: recording.noiseLevel,
      threshold: recording.threshold,
      transcriptLength: 0,
      confidence: 0,
    });
    return { text: "", confidence: 0 };
  }

  if (!recording.hadSpeech) {
    options?.onDebug?.({
      speechMode: "sarvam",
      lastSttStatus: null,
      recordingDurationMs: recording.durationMs,
      speechDetected: false,
      noiseLevel: recording.noiseLevel,
      threshold: recording.threshold,
      transcriptLength: 0,
      confidence: 0,
    });
    options?.onStatusMessage?.(
      "I didn't hear anything. Tap the mic and speak when you see 'Listening'."
    );
    return { text: "", confidence: 0, reason: "no_speech" };
  }

  if (!recording.blob) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLIENT_SARVAM_TIMEOUT_MS);

  try {
    const formData = new FormData();
    formData.append(
      "file",
      recording.blob,
      pickAudioFilename(recording.blob.type || "audio/webm")
    );

    const response = await fetch("/api/stt", {
      method: "POST",
      body: formData,
      signal: controller.signal,
    });
    if (!response.ok) {
      options?.onDebug?.({
        speechMode: "sarvam",
        lastSttStatus: response.status,
        recordingDurationMs: recording.durationMs,
        speechDetected: recording.hadSpeech,
        noiseLevel: recording.noiseLevel,
        threshold: recording.threshold,
        transcriptLength: 0,
        confidence: 0,
      });
      recordSarvamFailure(options?.onSarvamSessionFallback);
      options?.onStatusMessage?.("Please say that once more.");
      return null;
    }

    const data = (await response.json()) as {
      text?: string;
      transcript?: string;
      confidence?: number;
      detectedLang?: Lang | null;
    };

    const rawText =
      typeof data.text === "string"
        ? data.text
        : typeof data.transcript === "string"
          ? data.transcript
          : "";
    const safeText = redact(rawText).trim();

    if (!safeText) {
      options?.onDebug?.({
        speechMode: "sarvam",
        lastSttStatus: response.status,
        recordingDurationMs: recording.durationMs,
        speechDetected: recording.hadSpeech,
        noiseLevel: recording.noiseLevel,
        threshold: recording.threshold,
        transcriptLength: 0,
        confidence: 0,
      });
      recordSarvamFailure(options?.onSarvamSessionFallback);
      options?.onStatusMessage?.("Please say that once more.");
      return null;
    }

    recordSarvamSuccess();
    const confidence =
      typeof data.confidence === "number" ? data.confidence : 0.9;

    options?.onDebug?.({
      speechMode: "sarvam",
      lastSttStatus: response.status,
      recordingDurationMs: recording.durationMs,
      speechDetected: recording.hadSpeech,
      noiseLevel: recording.noiseLevel,
      threshold: recording.threshold,
      transcriptLength: safeText.length,
      confidence,
    });

    return {
      text: safeText,
      confidence,
      detectedLang: data.detectedLang ?? null,
    };
  } catch {
    options?.onDebug?.({
      speechMode: "sarvam",
      lastSttStatus: null,
      recordingDurationMs: recording.durationMs,
      speechDetected: recording.hadSpeech,
      noiseLevel: recording.noiseLevel,
      threshold: recording.threshold,
      transcriptLength: 0,
      confidence: 0,
    });
    recordSarvamFailure(options?.onSarvamSessionFallback);
    options?.onStatusMessage?.("Please say that once more.");
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Listens for a single spoken utterance.
 * Uses Sarvam Saaras (/api/stt) when available and healthy; falls back to browser
 * SpeechRecognition on error or empty transcript, switching to browser for the session after 2 failures.
 */
export async function listenOnce(
  lang: Lang,
  options?: ListenOptions
): Promise<ListenResult> {
  if (await isSarvamAvailable()) {
    options?.onListeningModeChange?.("sarvam");
    const sarvamResult = await listenWithSarvam(options);
    if (sarvamResult !== null) {
      return sarvamResult;
    }
  }

  options?.onListeningModeChange?.("browser");
  return listenWithBrowser(lang, options);
}

function stopActiveSpeech(): void {
  stopDemoAudio();

  if (activeAudioElement) {
    try {
      activeAudioElement.pause();
      activeAudioElement.currentTime = 0;
    } catch {
      // Ignore cleanup errors cleanly.
    }
    activeAudioElement = null;
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors cleanly.
    }
  }
}

async function speakWithBrowser(
  text: string,
  lang: Lang,
  options?: SpeakOptions
): Promise<void> {
  if (
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    options?.onMissingVoice?.();
    return;
  }

  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve();
    };

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = SPEECH_LOCALE_MAP[lang];
      utterance.rate = 0.85;

      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const matchingVoice =
        voices.find(
          (v) => v.lang.toLowerCase() === SPEECH_LOCALE_MAP[lang].toLowerCase()
        ) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));

      if (matchingVoice) {
        utterance.voice = matchingVoice;
      } else {
        options?.onMissingVoice?.();
      }

      utterance.onend = done;
      utterance.onerror = done;

      timer = setTimeout(done, 8000);
      window.speechSynthesis.speak(utterance);
    } catch {
      options?.onMissingVoice?.();
      done();
    }
  });
}

async function speakWithSarvam(
  text: string,
  lang: Lang,
  options?: SpeakOptions
): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CLIENT_SARVAM_TIMEOUT_MS);

  try {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
      signal: controller.signal,
    });
    if (!response.ok) {
      recordSarvamFailure(options?.onSarvamSessionFallback);
      return false;
    }

    const data = (await response.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!data.audioBase64 || typeof Audio === "undefined") {
      recordSarvamFailure(options?.onSarvamSessionFallback);
      return false;
    }

    recordSarvamSuccess();
    const mime = data.mimeType || "audio/wav";
    const audio = new Audio(`data:${mime};base64,${data.audioBase64}`);
    activeAudioElement = audio;

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (activeAudioElement === audio) {
          activeAudioElement = null;
        }
        resolve(ok);
      };

      audio.onended = () => done(true);
      audio.onerror = () => {
        recordSarvamFailure(options?.onSarvamSessionFallback);
        done(false);
      };
      Promise.resolve(audio.play()).catch(() => {
        recordSarvamFailure(options?.onSarvamSessionFallback);
        done(false);
      });
    });
  } catch {
    recordSarvamFailure(options?.onSarvamSessionFallback);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Speaks text aloud at a gentle elder-friendly pace (rate 0.85).
 * Cancels any active speech first; prefers Sarvam Bulbul TTS when available and
 * falls back cleanly to browser speechSynthesis.
 */
export async function speak(
  text: string,
  lang: Lang,
  options?: SpeakOptions
): Promise<void> {
  stopActiveSpeech();

  const safeText = redact(text).trim();
  if (!safeText) return;

  if (options?.preferDemoAudio) {
    const playedDemo = await playDemoAudioIfPresent(safeText, lang);
    if (playedDemo) return;
  }

  if (await isSarvamAvailable()) {
    const played = await speakWithSarvam(safeText, lang, options);
    if (played) return;
  }

  await speakWithBrowser(safeText, lang, options);
}

/**
 * Stops any active speech playback (TTS) and speech recognition (STT).
 */
export function stopAllSpeech(): void {
  stopActiveSpeech();
  if (activeRecognition) {
    try {
      activeRecognition.abort();
    } catch {
      // Ignore cleanup errors cleanly.
    }
    activeRecognition = null;
  }
}
