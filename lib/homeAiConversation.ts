/**
 * Remembers the elder's recent Home AI question-and-answer pairs on this device.
 *
 * Why this lives outside the HomeAiAsk component: a follow-up can be asked from
 * the big Home mic as well as from the "Ask another question" button. The big
 * mic starts a fresh HomeAiAsk panel, so the panel's own state would forget the
 * earlier question. Keeping the pairs here lets the new panel pick them up.
 *
 * Nothing is stored on disk or sent anywhere by this file. The pairs are only
 * sent when the elder taps "Ask BharatByte AI", exactly as before.
 */
import type { HomeAskPair } from "@/lib/homeAskClient";

/** The server accepts at most this many earlier pairs. */
export const MAX_HOME_AI_PAIRS = 3;

let pairs: HomeAskPair[] = [];

/** The pairs from the current conversation (oldest first). */
export function getHomeAiConversation(): HomeAskPair[] {
  return pairs;
}

/**
 * Adds one answered pair and returns the updated list.
 * When the list is full we keep the very first question (it says what the
 * conversation is about) plus the most recent ones.
 */
export function rememberHomeAiPair(pair: HomeAskPair): HomeAskPair[] {
  const next = [...pairs, pair];
  pairs = next.length <= MAX_HOME_AI_PAIRS ? next : [next[0], ...next.slice(-(MAX_HOME_AI_PAIRS - 1))];
  return pairs;
}

/** Forgets the conversation (the elder tapped "I'm done" or moved on to something else). */
export function clearHomeAiConversation(): void {
  pairs = [];
}
