/**
 * Pre-generated demo audio manifest and deterministic hashing helper.
 * Uses the exact same hash function in both scripts/generate-demo-audio.ts
 * and the browser client so reply lines resolve directly to static audio files.
 */
import { redact } from "@/lib/redact";
import { registerAudioElement } from "@/lib/stopAll";
import type { Lang } from "@/lib/types";

export type DemoAudioManifest = Record<string, string>;

const MANIFEST_URL = "/demo/audio/manifest.json";

let cachedManifest: DemoAudioManifest | null = null;
let activeDemoAudio: HTMLAudioElement | null = null;
let unregisterActiveDemoAudio: (() => void) | null = null;

function fnv1a32(bytes: Uint8Array, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Computes a deterministic 16-character hex hash for a (lang, text) reply line.
 */
export function demoAudioHash(text: string, lang: Lang): string {
  const safe = redact(text).trim();
  const payload = `${lang}:${safe}`;
  const bytes = new TextEncoder().encode(payload);
  const partA = fnv1a32(bytes, 0x811c9dc5);
  const partB = fnv1a32(bytes, 0x9e3779b9);
  return `${partA}${partB}`;
}

/**
 * Resets the cached manifest (intended for unit tests).
 */
export function resetDemoManifestCache(): void {
  cachedManifest = null;
}

/**
 * Loads /demo/audio/manifest.json once per session, returning {} if unavailable.
 */
export async function loadDemoManifest(): Promise<DemoAudioManifest> {
  if (cachedManifest !== null) return cachedManifest;

  try {
    const response = await fetch(MANIFEST_URL);
    if (!response.ok) {
      cachedManifest = {};
      return cachedManifest;
    }
    const data = (await response.json()) as DemoAudioManifest;
    cachedManifest = data && typeof data === "object" ? data : {};
    return cachedManifest;
  } catch {
    cachedManifest = {};
    return cachedManifest;
  }
}

/**
 * Stops any currently playing pre-generated demo audio element.
 */
export function stopDemoAudio(): void {
  unregisterActiveDemoAudio?.();
  unregisterActiveDemoAudio = null;
  if (!activeDemoAudio) return;
  try {
    activeDemoAudio.onended = null;
    activeDemoAudio.onerror = null;
    activeDemoAudio.pause();
    activeDemoAudio.currentTime = 0;
  } catch {
    // Ignore cleanup errors cleanly.
  }
  activeDemoAudio = null;
}

/**
 * Looks up (text, lang) in the pre-generated demo audio manifest and plays it.
 * Returns true if the file played cleanly, or false to fall back to normal speech.
 */
export async function playDemoAudioIfPresent(
  text: string,
  lang: Lang
): Promise<boolean> {
  if (typeof Audio === "undefined") return false;

  const manifest = await loadDemoManifest();
  const hash = demoAudioHash(text, lang);
  const fileUrl = manifest[hash];
  if (!fileUrl) return false;

  stopDemoAudio();

  return new Promise<boolean>((resolve) => {
    const audio = new Audio(fileUrl);
    activeDemoAudio = audio;
    let settled = false;
    let unregister: (() => void) | null = null;

    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      unregister?.();
      unregister = null;
      if (unregisterActiveDemoAudio === unregister) {
        unregisterActiveDemoAudio = null;
      }
      if (activeDemoAudio === audio) {
        activeDemoAudio = null;
      }
      resolve(ok);
    };

    unregister = registerAudioElement(audio, fileUrl.startsWith("blob:") ? fileUrl : undefined, () => {
      if (activeDemoAudio === audio) activeDemoAudio = null;
      done(true);
    });
    unregisterActiveDemoAudio = unregister;

    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    Promise.resolve(audio.play()).catch(() => done(false));
  });
}
