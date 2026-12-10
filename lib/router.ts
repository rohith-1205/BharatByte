/**
 * Multi-guide voice intent router and shared phrase scoring helper.
 * Compares normalized user text against start_phrases: single words allow
 * exact (<= 4 chars) or 0.25 edit-distance ratio; multi-word phrases require each
 * word to match individually in order (<= 3 chars exact, >= 4 chars max dist 1).
 */
import { getAllGuides } from "@/lib/guides";
import { levenshtein, scorePhraseMatch } from "@/lib/matcher";
import { normalize } from "@/lib/normalize";
import type { Guide } from "@/lib/types";

export interface GuideMatch {
  guide: Guide;
  score: number;
}

/**
 * Matches a multi-word phrase against a contiguous window in `textWords`.
 * Each word must match individually: exact for <= 3 code points (blocking short
 * false positives like "to" -> "auto") and edit distance <= 1 for longer words
 * (preserving 1-letter typos like "bok" -> "book" and "cal" -> "call"), while
 * keeping overall phrase edit ratio <= 0.25.
 */
function matchMultiWordPhrase(
  textWords: string[],
  phraseWords: string[],
  normPhrase: string
): number | null {
  if (phraseWords.length === 0 || textWords.length < phraseWords.length) {
    return null;
  }

  const normPhraseLen = Array.from(normPhrase).length;
  const maxTotalDist = Math.floor(normPhraseLen * 0.25);
  let bestScore = 0;

  for (let i = 0; i <= textWords.length - phraseWords.length; i++) {
    let totalDist = 0;
    let windowMatches = true;

    for (let j = 0; j < phraseWords.length; j++) {
      const pWord = phraseWords[j];
      const tWord = textWords[i + j];
      const pLen = Array.from(pWord).length;

      if (tWord === pWord) continue;

      const maxWordDist = pLen <= 3 ? 0 : 1;
      const dist = levenshtein(tWord, pWord);
      if (dist > maxWordDist) {
        windowMatches = false;
        break;
      }
      totalDist += dist;
    }

    if (windowMatches && totalDist <= maxTotalDist) {
      const ratio = normPhraseLen > 0 ? totalDist / normPhraseLen : 1;
      const score = Math.max(0, 1 - ratio);
      if (score > bestScore) {
        bestScore = score;
      }
    }
  }

  return bestScore > 0 ? bestScore : null;
}

/**
 * Scores normalized user text against an arbitrary list of phrases using the
 * shared single-word / multi-word router rules. Returns best score in [0, 1].
 */
export function scorePhrasesAgainstText(
  normText: string,
  phrases: readonly string[]
): number {
  if (!normText) return 0;

  const textWords = normText.split(" ").filter(Boolean);
  let bestScore = 0;

  for (const phrase of phrases) {
    const normPhrase = normalize(phrase);
    if (!normPhrase) continue;

    const phraseWords = normPhrase.split(" ").filter(Boolean);
    let candidateScore = 0;

    if (phraseWords.length === 1) {
      const phraseLen = Array.from(phraseWords[0]).length;
      const ratioLimit = phraseLen <= 4 ? 0 : 0.25;
      const hit = scorePhraseMatch(normText, phraseWords[0], ratioLimit);
      if (hit) {
        candidateScore = Math.max(0, 1 - hit.ratio);
      }
    } else {
      candidateScore =
        matchMultiWordPhrase(textWords, phraseWords, normPhrase) ?? 0;
    }

    if (candidateScore > bestScore) {
      bestScore = candidateScore;
    }
  }

  return bestScore;
}

/**
 * Checks user text against the start_phrases of every guide and returns
 * matching guides ordered from highest score (max 1.0) to lowest.
 */
export function detectGuide(text: string): GuideMatch[] {
  const normText = normalize(text);
  if (!normText) return [];

  const matches: GuideMatch[] = [];

  for (const guide of getAllGuides()) {
    const bestScore = scorePhrasesAgainstText(normText, guide.start_phrases);
    if (bestScore > 0) {
      matches.push({ guide, score: bestScore });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}
