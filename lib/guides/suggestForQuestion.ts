/**
 * Question-based guide suggestion helper for ScreenHelp.
 * Matches an elder's spoken or typed screen question against loaded official and
 * family guides (start_phrases + cleaned titles), returning a guide only on a
 * confident match and preferring family-taught guides when scores tie.
 */
import { getAllGuides } from "@/lib/guides";
import { scorePhraseMatch } from "@/lib/matcher";
import { normalize } from "@/lib/normalize";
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

function scoreCandidatePhrase(normQuestion: string, phrase: string): number {
  const normPhrase = normalize(phrase);
  if (!normPhrase) return 0;

  const phraseLen = Array.from(normPhrase).length;
  const ratioLimit = phraseLen <= 4 ? 0 : 0.25;

  // Match phrase inside the question (e.g. "please help how to make payment" -> "how to make payment").
  const forward = scorePhraseMatch(normQuestion, normPhrase, ratioLimit);
  let best = forward ? Math.max(0, 1 - forward.ratio) : 0;

  // Also check if a multi-word question matches inside a slightly longer guide phrase.
  const qWords = normQuestion.split(" ").filter(Boolean);
  if (qWords.length >= 2) {
    const reverse = scorePhraseMatch(normPhrase, normQuestion, ratioLimit);
    if (reverse) {
      best = Math.max(best, Math.max(0, 1 - reverse.ratio));
    }
  }

  return best;
}

/**
 * Returns the best matching guide for the elder's question, or null when no guide
 * meets the confidence threshold. Prefers family-taught guides on ties.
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
    const candidates = new Set<string>();

    for (const phrase of guide.start_phrases) {
      const cleaned = cleanGuideTitle(phrase);
      if (cleaned) candidates.add(cleaned);
      if (phrase.trim()) candidates.add(phrase.trim());
    }

    const localizedTitle = cleanGuideTitle(guide.title[lang] ?? "");
    if (localizedTitle) candidates.add(localizedTitle);
    const englishTitle = cleanGuideTitle(guide.title.en ?? "");
    if (englishTitle) candidates.add(englishTitle);

    let guideBest = 0;
    for (const candidate of candidates) {
      const normCandidate = normalize(candidate);
      if (!normCandidate) continue;
      // Ignore bare app-name phrases ("swiggy", "uber") so unrelated questions on that app don't match.
      if (normCandidate === normAppId || normCandidate === normAppName) {
        continue;
      }

      const candidateScore = scoreCandidatePhrase(normQuestion, candidate);
      if (candidateScore > guideBest) {
        guideBest = candidateScore;
      }
    }

    if (guideBest < MIN_CONFIDENT_QUESTION_SCORE) continue;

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
