/**
 * Pure fuzzy string matching utilities using Levenshtein edit distance.
 * Used for matching spoken/typed English, Tamil, and Hindi phrases reliably.
 */
import { normalize } from "@/lib/normalize";

/**
 * Computes the Unicode code-point Levenshtein edit distance between two strings.
 */
export function levenshtein(a: string, b: string): number {
  const charsA = Array.from(a);
  const charsB = Array.from(b);
  const m = charsA.length;
  const n = charsB.length;

  if (m === 0) return n;
  if (n === 0) return m;

  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = charsA[i - 1] === charsB[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    [prev, curr] = [curr, prev];
  }

  return prev[n];
}

export interface MatchScore {
  phrase: string;
  distance: number;
  ratio: number;
  length: number;
}

/**
 * Scores a single phrase against normalized text using word windows of the same word count.
 * Returns null if no window is within maxDistanceRatio.
 */
export function scorePhraseMatch(
  normalizedText: string,
  phrase: string,
  maxDistanceRatio = 0.25
): MatchScore | null {
  const normPhrase = normalize(phrase);
  if (!normalizedText || !normPhrase) return null;

  const phraseLen = Array.from(normPhrase).length;
  const textWords = normalizedText.split(" ").filter(Boolean);
  const phraseWords = normPhrase.split(" ").filter(Boolean);

  if (phraseWords.length === 0 || textWords.length < phraseWords.length) {
    return null;
  }

  // Exact whole-word/phrase boundary check first.
  if (` ${normalizedText} `.includes(` ${normPhrase} `)) {
    return { phrase, distance: 0, ratio: 0, length: phraseLen };
  }

  const maxAllowedDistance = Math.floor(phraseLen * maxDistanceRatio);
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i <= textWords.length - phraseWords.length; i++) {
    const windowStr = textWords.slice(i, i + phraseWords.length).join(" ");
    const dist = levenshtein(windowStr, normPhrase);
    if (dist < bestDistance) {
      bestDistance = dist;
    }
  }

  if (bestDistance <= maxAllowedDistance) {
    return {
      phrase,
      distance: bestDistance,
      ratio: phraseLen > 0 ? bestDistance / phraseLen : 1,
      length: phraseLen,
    };
  }

  return null;
}

/**
 * Returns true if the phrase appears in text exactly or any word window of the
 * same word length is within maxDistanceRatio edit distance.
 */
export function fuzzyIncludes(
  text: string,
  phrase: string,
  maxDistanceRatio = 0.25
): boolean {
  const normText = normalize(text);
  const normPhrase = normalize(phrase);
  if (!normText || !normPhrase) return false;

  if (normText.includes(normPhrase) && normPhrase.length >= 4) {
    return true;
  }

  return scorePhraseMatch(normText, normPhrase, maxDistanceRatio) !== null;
}

/**
 * Returns the best matching phrase from a list, or null if none match.
 * Prefers lower edit-distance ratio, breaking ties by longer phrase length.
 */
export function matchAny(text: string, phrases: string[]): string | null {
  const normText = normalize(text);
  if (!normText || phrases.length === 0) return null;

  let best: MatchScore | null = null;

  for (const phrase of phrases) {
    const score = scorePhraseMatch(normText, phrase);
    if (!score) continue;

    if (
      !best ||
      score.ratio < best.ratio ||
      (score.ratio === best.ratio && score.length > best.length)
    ) {
      best = score;
    }
  }

  return best ? best.phrase : null;
}
