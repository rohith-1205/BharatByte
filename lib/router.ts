/**
 * Multi-guide voice intent router.
 * Compares user text against start_phrases of all fixed guides using fuzzy matching
 * and returns sorted { guide, score } matches.
 */
import { getAllGuides } from "@/lib/guides";
import { scorePhraseMatch } from "@/lib/matcher";
import { normalize } from "@/lib/normalize";
import type { Guide } from "@/lib/types";

export interface GuideMatch {
  guide: Guide;
  score: number;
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
    let bestScore = 0;

    for (const phrase of guide.start_phrases) {
      const phraseLen = Array.from(normalize(phrase)).length;
      const ratioLimit = phraseLen <= 4 ? 0 : 0.25;
      const hit = scorePhraseMatch(normText, phrase, ratioLimit);
      if (!hit) continue;

      const candidateScore = Math.max(0, 1 - hit.ratio);
      if (candidateScore > bestScore) {
        bestScore = candidateScore;
      }
    }

    if (bestScore > 0) {
      matches.push({ guide, score: bestScore });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}
