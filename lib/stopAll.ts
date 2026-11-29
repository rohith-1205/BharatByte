/**
 * Central audio, speech, microphone, and demo-timer teardown utility.
 * Ensures Chrome's process-wide speechSynthesis queue, HTMLAudioElements,
 * object URLs, SpeechRecognition, MediaRecorder/mic tracks, and demo timers
 * are cancelled immediately on tab close, visibility hide, pause, or new turns.
 */

export interface TrackedAudioEntry {
  audio: HTMLAudioElement;
  objectUrl?: string;
  onCancel?: () => void;
}

export interface TrackedRecognition {
  abort: () => void;
}

export interface TrackedRecorderEntry {
  recorder?: { state?: string; stop: () => void } | null;
  stream?: MediaStream | null;
  cleanup?: () => void;
}

interface TrackedDemoTimer {
  id: ReturnType<typeof setTimeout>;
  onClear?: () => void;
}

const activeAudioEntries = new Set<TrackedAudioEntry>();
const activeObjectUrls = new Set<string>();
const activeRecognitions = new Set<TrackedRecognition>();
const activeRecorders = new Set<TrackedRecorderEntry>();
const demoTimers = new Map<ReturnType<typeof setTimeout>, TrackedDemoTimer>();
const demoCancelHandlers = new Set<() => void>();
const extraStopHandlers = new Set<() => void>();

let speakEpoch = 0;
let isStoppingAll = false;

/**
 * Advances and returns the speech epoch so stale async speak() calls abort
 * instead of queuing behind newer speech or stopAllAudio().
 */
export function advanceSpeakEpoch(): number {
  speakEpoch += 1;
  return speakEpoch;
}

/**
 * Returns the current speech epoch counter.
 */
export function getSpeakEpoch(): number {
  return speakEpoch;
}

/**
 * Registers an HTMLAudioElement (and optional blob object URL) for cleanup.
 */
export function registerAudioElement(
  audio: HTMLAudioElement,
  objectUrl?: string,
  onCancel?: () => void
): () => void {
  const entry: TrackedAudioEntry = { audio, objectUrl, onCancel };
  activeAudioEntries.add(entry);
  if (objectUrl) {
    activeObjectUrls.add(objectUrl);
  }
  return () => {
    activeAudioEntries.delete(entry);
    if (objectUrl && activeObjectUrls.has(objectUrl)) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore revoke errors.
      }
      activeObjectUrls.delete(objectUrl);
    }
  };
}

/**
 * Registers a blob object URL so stopAllAudio() always revokes it.
 */
export function registerObjectUrl(url: string): () => void {
  if (url.startsWith("blob:")) {
    activeObjectUrls.add(url);
  }
  return () => {
    if (activeObjectUrls.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors.
      }
      activeObjectUrls.delete(url);
    }
  };
}

/**
 * Registers an active SpeechRecognition instance so stopAllAudio() can abort it.
 */
export function registerRecognition(recognition: TrackedRecognition): () => void {
  activeRecognitions.add(recognition);
  return () => {
    activeRecognitions.delete(recognition);
  };
}

/**
 * Registers an active MediaRecorder and MediaStream so stopAllAudio() stops tracks.
 */
export function registerRecorder(entry: TrackedRecorderEntry): () => void {
  activeRecorders.add(entry);
  return () => {
    activeRecorders.delete(entry);
  };
}

/**
 * Registers a demo delay timer so stopAllAudio() clears it immediately.
 */
export function registerDemoTimer(
  id: ReturnType<typeof setTimeout>,
  onClear?: () => void
): () => void {
  demoTimers.set(id, { id, onClear });
  return () => {
    demoTimers.delete(id);
  };
}

/**
 * Registers a callback that cancels the active demo run state.
 */
export function registerDemoCancel(handler: () => void): () => void {
  demoCancelHandlers.add(handler);
  return () => {
    demoCancelHandlers.delete(handler);
  };
}

/**
 * Registers an extra cleanup handler (e.g. speech module teardown).
 */
export function registerStopHandler(handler: () => void): () => void {
  extraStopHandlers.add(handler);
  return () => {
    extraStopHandlers.delete(handler);
  };
}

/**
 * Cancels any playing or queued speech (speechSynthesis + HTMLAudioElements + object URLs)
 * without tearing down demo scenario loops; safe to call before each new speak().
 */
export function cancelQueuedSpeech(): void {
  advanceSpeakEpoch();

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cleanup errors cleanly.
    }
  }

  for (const entry of Array.from(activeAudioEntries)) {
    const { audio, objectUrl, onCancel } = entry;
    try {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.currentTime = 0;
      if (audio.src?.startsWith("blob:")) {
        activeObjectUrls.add(audio.src);
      }
      audio.removeAttribute?.("src");
    } catch {
      // Ignore cleanup errors cleanly.
    }
    try {
      onCancel?.();
    } catch {
      // Ignore cancel callback errors.
    }
    if (objectUrl && activeObjectUrls.has(objectUrl)) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore revoke errors.
      }
      activeObjectUrls.delete(objectUrl);
    }
  }
  activeAudioEntries.clear();

  for (const url of Array.from(activeObjectUrls)) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore revoke errors.
    }
  }
  activeObjectUrls.clear();
}

/**
 * Stops ALL audio, speech synthesis, speech recognition, MediaRecorder & mic tracks,
 * object URLs, and demo timers/scenarios immediately.
 */
export function stopAllAudio(): void {
  if (isStoppingAll) return;
  isStoppingAll = true;

  try {
    cancelQueuedSpeech();

    for (const rec of Array.from(activeRecognitions)) {
      try {
        rec.abort();
      } catch {
        // Ignore abort errors.
      }
    }
    activeRecognitions.clear();

    for (const entry of Array.from(activeRecorders)) {
      try {
        entry.cleanup?.();
      } catch {
        // Ignore cleanup errors.
      }
      try {
        if (entry.recorder && entry.recorder.state === "recording") {
          entry.recorder.stop();
        }
      } catch {
        // Ignore stop errors.
      }
      try {
        entry.stream?.getTracks().forEach((track) => track.stop());
      } catch {
        // Ignore track stop errors.
      }
    }
    activeRecorders.clear();

    for (const timer of Array.from(demoTimers.values())) {
      clearTimeout(timer.id);
      try {
        timer.onClear?.();
      } catch {
        // Ignore timer callback errors.
      }
    }
    demoTimers.clear();

    for (const cancelDemo of Array.from(demoCancelHandlers)) {
      try {
        cancelDemo();
      } catch {
        // Ignore cancel errors.
      }
    }

    for (const handler of Array.from(extraStopHandlers)) {
      try {
        handler();
      } catch {
        // Ignore handler errors.
      }
    }
  } finally {
    isStoppingAll = false;
  }
}
