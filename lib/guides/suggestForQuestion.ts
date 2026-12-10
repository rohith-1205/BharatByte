/**
 * Question-based guide suggestion helper for ScreenHelp.
 * Uses the shared phrase scorer (lib/router.ts) and plausibility guard (lib/guideGuard.ts)
 * rather than duplicating a separate matcher, preferring family-taught guides on ties.
 */
import { isPlausibleGuideStart } from "@/lib/guideGuard";
import { getAllGuides } from "@/lib/guides";
import { normalize } from "@/lib/normalize";
import { scorePhrasesAgainstText } from "@/lib/router";
import type { Guide, Lang } from "@/lib/types";

const MIN_CONFIDENT_QUESTION_SCORE = 0.75;
const TIE_EPSILON = 0.001;

/**
 * Strips a leading "On <App>:" prefix and trailing "?" from a guide title
 * so family-authored requests read cleanly as task titles.
 */
export function cleanGuideTitle(rawTitle: string): string {
  return rawTitle
    .trim()
    .replace(/^on\s+[^:]{1,30}:\s*/i, "")
    .replace(/\?+$/, "")
    .trim();
}

/**
 * Returns the best matching guide for the elder's question, or null when no guide
 * meets the confidence threshold and plausibility guard. Prefers family-taught guides on ties.
 */
export function suggestGuideForQuestion(
  question: string,
  lang: Lang
): Guide | null {
  const normQuestion = normalize(question);
  if (!normQuestion) return null;

  let bestGuide: Guide | null = null;
  let bestScore = 0;

  for (const guide of getAllGuides()) {
    const normAppId = normalize(guide.app_id);
    const normAppName = normalize(guide.app_name ?? "");
    const candidates: string[] = [];

    const addCandidate = (raw: string) => {
      const norm = normalize(raw);
      if (!norm) return;
      // Ignore bare app-name phrases ("swiggy", "uber") so unrelated questions on that app don't match.
      if (norm === normAppId || norm === normAppName) return;
      candidates.push(raw);
    };

    for (const phrase of guide.start_phrases) {
      addCandidate(cleanGuideTitle(phrase));
      addCandidate(phrase);
    }
    addCandidate(cleanGuideTitle(guide.title[lang] ?? ""));
    addCandidate(cleanGuideTitle(guide.title.en ?? ""));

    // Use the shared strict phrase router so "to book" never matches "auto book".
    const guideBest = scorePhrasesAgainstText(normQuestion, candidates);
    if (
      guideBest < MIN_CONFIDENT_QUESTION_SCORE ||
      !isPlausibleGuideStart(question, guide)
    ) {
      continue;
    }

    if (!bestGuide || guideBest > bestScore + TIE_EPSILON) {
      bestScore = guideBest;
      bestGuide = guide;
    } else if (
      Math.abs(guideBest - bestScore) <= TIE_EPSILON &&
      guide.source === "family" &&
      bestGuide.source !== "family"
    ) {
      bestScore = guideBest;
      bestGuide = guide;
    }
  }

  return bestGuide;
}
