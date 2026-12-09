/**
 * Shared helper for "Ask my family to teach me" requests.
 * Turns what the elder said into a short, safe line of text: digits redacted,
 * spaces tidied, trimmed to 80 characters, and refused if it looks like a scam.
 * Used by the elder phone (preview) AND again by the server (never trust the client).
 */
import { redact } from "@/lib/redact";
import { checkSafety } from "@/lib/safety";

/** The longest request text we ever send or store. */
export const TEACH_REQUEST_MAX_LENGTH = 80;

/** Redacts 4-8 digit numbers, collapses spaces, and trims to 80 characters. */
export function cleanTeachRequestText(rawText: string): string {
  const redacted = redact(rawText).replace(/\s+/g, " ").trim();
  return redacted.slice(0, TEACH_REQUEST_MAX_LENGTH).trim();
}

/** True when the text matches any lib/safety.ts scam rule. */
export function isUnsafeTeachRequest(text: string): boolean {
  return checkSafety(redact(text)).risky;
}

/**
 * Returns the cleaned request text, or null when there is nothing to send
 * or the request matches a safety rule (we never offer teaching for scams).
 */
export function prepareTeachRequestText(rawText: string): string | null {
  // Check the full text first, so trimming can never hide a risky phrase.
  if (isUnsafeTeachRequest(rawText)) return null;

  const cleaned = cleanTeachRequestText(rawText);
  if (!cleaned || isUnsafeTeachRequest(cleaned)) return null;
  return cleaned;
}
