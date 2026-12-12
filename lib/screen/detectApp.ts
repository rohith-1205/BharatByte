/**
 * Pure screenshot screen helpers for on-device ScreenHelp:
 *  - detectScreenGuide: matches OCR words against loaded guides so BharatByte can
 *    suggest the likely app when the user opens ScreenHelp from an unknown screen.
 *  - buildSafeScreenWords: removes 4-8 digit blacked-out boxes, runs redact(),
 *    and caps the shared word list to 40 short deduplicated strings.
 *  - isPaymentTargetWord: flags payment-related buttons for extra caution.
 */
import type { GuideStepV2 } from "@/lib/contracts/guide";
import { APP_DISPLAY_NAMES } from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import { isPaymentActionTarget } from "@/lib/paymentPatterns";
import { redact } from "@/lib/redact";
import { findTarget } from "@/lib/screen/findTarget";
import { getWordBbox, type OcrBox, type OcrWord } from "@/lib/screen/types";
import type { Guide } from "@/lib/types";

export const MAX_SAFE_SCREEN_WORDS = 40;
export const MAX_SCREEN_WORD_LENGTH = 40;

const DIGIT_SENSITIVE_PATTERN = /^\d{4,8}$/;

function boxesOverlap(a: OcrBox, b: OcrBox): boolean {
  const noOverlap =
    a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
  return !noOverlap;
}

export interface DetectedScreenGuide {
  guide: Guide;
  stepIndex: number;
}

/**
 * Counts how many distinct normalized expected_screen_keywords from a step appear
 * inside the normalized OCR text.
 */
function countDistinctStepKeywords(
  normalizedOcr: string,
  keywords: readonly string[]
): number {
  const uniqueKeywords = new Set<string>();
  for (const kw of keywords) {
    const normKw = normalize(kw);
    if (normKw.length >= 2) {
      uniqueKeywords.add(normKw);
    }
  }

  let hits = 0;
  for (const kw of uniqueKeywords) {
    if (normalizedOcr.includes(kw)) {
      hits += 1;
    }
  }
  return hits;
}

/**
 * Suggests a guide + starting step ONLY when the screenshot genuinely matches one
 * of that guide's step screens: requires >= 2 distinct expected_screen_keywords on
 * the SAME step AND that step's target_words found on screen (status === "found").
 * Generic app names alone (e.g. "Swiggy", "Home" on a cart screen) never trigger it.
 */
export function detectScreenGuide(
  words: readonly OcrWord[],
  guides: readonly Guide[]
): DetectedScreenGuide | null {
  const normalizedOcr = normalize(words.map((w) => w.text).join(" "));
  if (!normalizedOcr) return null;

  let bestMatch: DetectedScreenGuide | null = null;
  let bestScore = 0;
  let tiedDifferentGuide = false;

  for (const guide of guides) {
    let bestStepForGuide: DetectedScreenGuide | null = null;
    let bestStepScore = 0;

    for (let stepIndex = 0; stepIndex < guide.steps.length; stepIndex += 1) {
      const step = guide.steps[stepIndex];
      const keywords = step.expected_screen_keywords ?? [];
      const hits = countDistinctStepKeywords(normalizedOcr, keywords);
      if (hits < 2) continue;

      const targetWords = (step as GuideStepV2).target_words ?? [];
      if (targetWords.length === 0) continue;

      const targetFind = findTarget(words, targetWords);
      if (targetFind.status !== "found") continue;

      if (hits > bestStepScore) {
        bestStepScore = hits;
        bestStepForGuide = { guide, stepIndex };
      }
    }

    if (!bestStepForGuide) continue;

    if (bestStepScore > bestScore) {
      bestScore = bestStepScore;
      bestMatch = bestStepForGuide;
      tiedDifferentGuide = false;
    } else if (bestStepScore === bestScore) {
      tiedDifferentGuide = true;
    }
  }

  if (!bestMatch || tiedDifferentGuide) {
    return null;
  }

  return bestMatch;
}

/**
 * Filters OCR words so blacked-out 4-8 digit numbers never leave the screen:
 * drops any word whose bounding box touches a blackout box or matches 4-8 digits,
 * runs redact(), caps each string to 40 chars, and keeps at most 40 unique entries.
 */
export function buildSafeScreenWords(
  words: readonly OcrWord[],
  blackoutBoxes: readonly OcrBox[]
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const word of words) {
    const compact = word.text.replace(/[\s-]+/g, "");
    if (DIGIT_SENSITIVE_PATTERN.test(compact)) {
      continue;
    }

    const box = getWordBbox(word);
    const hasCoords = box.x1 > box.x0 && box.y1 > box.y0;
    if (
      hasCoords &&
      blackoutBoxes.some((blackBox) => boxesOverlap(box, blackBox))
    ) {
      continue;
    }

    const cleaned = redact(word.text)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_SCREEN_WORD_LENGTH)
      .trim();

    if (!cleaned || cleaned === "[REDACTED]") {
      continue;
    }

    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);

    if (result.length >= MAX_SAFE_SCREEN_WORDS) {
      break;
    }
  }

  return result;
}

/** True when an AI-chosen button label (with optional screen context) is a payment action. */
export function isPaymentTargetWord(
  word: string | null | undefined,
  screenLines?: readonly { text: string }[]
): boolean {
  return isPaymentActionTarget(word, screenLines);
}

/** Returns a nicely capitalized app name for a guide (e.g. "Uber", "Swiggy"). */
export function getGuideAppDisplayName(guide: Guide): string {
  if (guide.app_name) return guide.app_name;
  const known = APP_DISPLAY_NAMES[guide.app_id.toLowerCase()];
  if (known) return known;
  return guide.app_id
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
