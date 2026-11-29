/**
 * Client-side speech input (STT) and output (TTS) wrapper.
 * Uses browser Web Speech API by default with zero API keys, and automatically
 * upgrades to /api/stt and /api/tts when /api/status reports Sarvam is available,
 * falling back cleanly to browser speech if server calls fail (logging at most
 * one console warning without any transcript text).
 * Never logs raw transcripts anywhere.
 */
import { redact } from "@/lib/redact";
import type { Lang } from "@/lib/types";

export const SPEECH_LOCALE_MAP: Record<Lang, string> = {
  ta: "ta-IN",
  hi: "hi-IN",
  en: "en-IN",
};

export interface ListenOptions {
  onPermissionDenied?: () => void;
}

export interface SpeakOptions {
  onMissingVoice?: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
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

/**
 * Logs at most one console warning when falling back from Sarvam to browser speech.
 * Never includes any transcript or spoken text.
 */
function warnSarvamFallbackOnce(): void {
  if (hasWarnedSarvamFallback) return;
  hasWarnedSarvamFallback = true;
  console.warn(
    "Sarvam speech route unavailable; falling back to browser voice."
  );
}

/**
 * Resets the single-warning guard (intended for unit tests).
 */
export function resetSarvamWarningState(): void {
  hasWarnedSarvamFallback = false;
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
): Promise<{ text: string; confidence: number }> {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    return { text: "", confidence: 0 };
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (text: string, confidence: number) => {
      if (settled) return;
      settled = true;
      resolve({ text, confidence });
    };

    try {
      const recognition = new Ctor();
      activeRecognition = recognition;
      recognition.lang = SPEECH_LOCALE_MAP[lang];
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        if (activeRecognition === recognition) activeRecognition = null;
        const alt = event.results?.[0]?.[0];
        const rawText = typeof alt?.transcript === "string" ? alt.transcript : "";
        const safeText = redact(rawText).trim();
        const conf =
          typeof alt?.confidence === "number" && alt.confidence > 0
            ? alt.confidence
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
        // Handle errors such as no-speech or not-allowed cleanly without throwing.
        finish("", 0);
      };

      recognition.onend = () => {
        if (activeRecognition === recognition) activeRecognition = null;
        finish("", 0);
      };

      recognition.start();
    } catch {
      finish("", 0);
    }
  });
}

async function recordAudioClip(
  maxMs = 6000,
  options?: ListenOptions
): Promise<Blob | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.getUserMedia ||
    typeof MediaRecorder === "undefined"
  ) {
    return null;
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    const errName = (err as { name?: string })?.name;
    if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
      options?.onPermissionDenied?.();
    }
    return null;
  }

  return new Promise((resolve) => {
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream);

    const stopAll = () => {
      stream.getTracks().forEach((track) => track.stop());
    };

    const timer = setTimeout(() => {
      if (recorder.state === "recording") {
        recorder.stop();
      }
    }, maxMs);

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = () => {
      clearTimeout(timer);
      stopAll();
      resolve(null);
    };

    recorder.onstop = () => {
      clearTimeout(timer);
      stopAll();
      if (chunks.length === 0) {
        resolve(null);
        return;
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
    };

    recorder.start();
  });
}

async function listenWithSarvam(
  lang: Lang,
  options?: ListenOptions
): Promise<{ text: string; confidence: number } | null> {
  try {
    const audioBlob = await recordAudioClip(6000, options);
    if (!audioBlob) return null;

    const formData = new FormData();
    formData.append("file", audioBlob, "speech.webm");
    formData.append("language_code", SPEECH_LOCALE_MAP[lang]);

    const response = await fetch("/api/stt", {
      method: "POST",
      body: formData,
    });
    if (!response.ok) {
      warnSarvamFallbackOnce();
      return null;
    }

    const data = (await response.json()) as { transcript?: string };
    const safeText = redact(
      typeof data.transcript === "string" ? data.transcript : ""
    ).trim();
    if (!safeText) {
      return { text: "", confidence: 0 };
    }
    return { text: safeText, confidence: 0.9 };
  } catch {
    warnSarvamFallbackOnce();
    return null;
  }
}

/**
 * Listens for a single spoken utterance in the selected language.
 * Uses /api/stt if /api/status reports Sarvam is available, otherwise
 * uses browser SpeechRecognition (falling back to browser if Sarvam fails).
 */
export async function listenOnce(
  lang: Lang,
  options?: ListenOptions
): Promise<{ text: string; confidence: number }> {
  if (await isSarvamAvailable()) {
    const sarvamResult = await listenWithSarvam(lang, options);
    if (sarvamResult !== null) {
      return sarvamResult;
    }
  }

  return listenWithBrowser(lang, options);
}

function stopActiveSpeech(): void {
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

      // Resolve cleanly if the host environment does not fire speech events.
      timer = setTimeout(done, 8000);
      window.speechSynthesis.speak(utterance);
    } catch {
      options?.onMissingVoice?.();
      done();
    }
  });
}

async function speakWithSarvam(text: string, lang: Lang): Promise<boolean> {
  try {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
    });
    if (!response.ok) {
      warnSarvamFallbackOnce();
      return false;
    }

    const data = (await response.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!data.audioBase64 || typeof Audio === "undefined") {
      warnSarvamFallbackOnce();
      return false;
    }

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
        warnSarvamFallbackOnce();
        done(false);
      };
      Promise.resolve(audio.play()).catch(() => {
        warnSarvamFallbackOnce();
        done(false);
      });
    });
  } catch {
    warnSarvamFallbackOnce();
    return false;
  }
}

/**
 * Speaks text aloud at a gentle elder-friendly pace (rate 0.85).
 * Cancels any active speech first; prefers Sarvam TTS when available and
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

  if (await isSarvamAvailable()) {
    const played = await speakWithSarvam(safeText, lang);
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
