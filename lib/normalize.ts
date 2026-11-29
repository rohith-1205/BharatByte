/**
 * Pure Unicode-safe text normalization utility.
 * Lowercases, trims, removes punctuation, and collapses spaces while preserving
 * English, Tamil (including vowel signs/pulli), and Devanagari (including matras).
 */

/**
 * Normalizes multilingual text for deterministic matching.
 * Preserves Unicode letters (\p{L}), combining marks (\p{M}), and digits (\p{N}).
 */
export function normalize(text: string): string {
  if (!text) return "";

  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
