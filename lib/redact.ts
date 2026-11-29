/**
 * Pure text redaction utility.
 * Replaces any run of 4 to 8 digits (including digits separated by spaces or dashes)
 * with "[REDACTED]" before any text is logged or sent to a server.
 */

const DIGIT_RUN_4_TO_8 = /(?<!\d)\d(?:[ -]?\d){3,7}(?!\d)/g;

/**
 * Replaces standalone 4-to-8 digit numbers (continuous, spaced, or dashed)
 * with "[REDACTED]" while leaving shorter house numbers and longer sequences intact.
 */
export function redact(text: string): string {
  if (!text) return "";
  return text.replace(DIGIT_RUN_4_TO_8, "[REDACTED]");
}
