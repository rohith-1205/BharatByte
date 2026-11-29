/**
 * Bounded in-memory TTS audio cache keyed by SHA-256 hash of language + redacted text.
 * Extracted from app/api/tts/route.ts so Next.js route files export only HTTP handlers.
 */
import { createHash } from "node:crypto";
import type { Lang } from "@/lib/types";

const MAX_CACHE_ENTRIES = 100;
const ttsCache = new Map<string, string>();

function hashKey(text: string, lang: Lang): string {
  return createHash("sha256").update(`${lang}:${text}`).digest("hex");
}

/**
 * Returns cached base64 audio for (lang, text), if present.
 */
export function getCachedTtsAudio(text: string, lang: Lang): string | undefined {
  return ttsCache.get(hashKey(text, lang));
}

/**
 * Stores base64 audio in the bounded in-memory cache.
 */
export function setCachedTtsAudio(
  text: string,
  lang: Lang,
  audioBase64: string
): void {
  const key = hashKey(text, lang);
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, audioBase64);
}

/**
 * Clears the in-memory TTS cache (intended for unit tests).
 */
export function clearTtsCache(): void {
  ttsCache.clear();
}
