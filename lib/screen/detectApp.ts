/**
 * Pure screenshot screen helpers for on-device ScreenHelp:
 *  - detectScreenGuide: matches OCR words against loaded guides so BharatByte can
 *    suggest the likely app when the user opens ScreenHelp from an unknown screen.
 *  - buildSafeScreenWords: removes 4-8 digit blacked-out boxes, runs redact(),
 *    and caps the shared word list to 40 short deduplicated strings.
 *  - isPaymentTargetWord: flags payment-related buttons for extra caution.
 */
import { APP_DISPLAY_NAMES } from "@/lib/messages";
import { redact } from "@/lib/redact";
import { getWordBbox, type OcrBox, type OcrWord } from "@/lib/screen/types";
import type { Guide } from "@/lib/types";

export const MAX_SAFE_SCREEN_WORDS = 40;
export const MAX_SCREEN_WORD_LENGTH = 40;

const DIGIT_SENSITIVE_PATTERN = /^\d{4,8}$/;
const PAYMENT_TARGET_PATTERN =
  /pay|payment|transfer|send money|upi|place order/i;

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function boxesOverlap(a: OcrBox, b: OcrBox): boolean {
  const noOverlap =
    a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0;
  return !noOverlap;
}

/**
 * Counts how many distinct keywords, target words, or the app name for a guide
 * appear inside the OCR screen text.
 */
function scoreGuideAgainstScreen(joinedLower: string, guide: Guide): number {
  const seen = new Set<string>();
  let score = 0;

  const appLower = normalizeText(guide.app_name || guide.app_id);
  if (appLower && joinedLower.includes(appLower)) {
    seen.add(`app:${appLower}`);
    score += 1;
  }

  for (const step of guide.steps) {
    for (const kw of step.expected_screen_keywords) {
      const needle = normalizeText(kw);
      if (needle.length < 2 || seen.has(needle)) continue;
      if (joinedLower.includes(needle)) {
        seen.add(needle);
        score += 1;
      }
    }
    for (const targetWord of step.target_words ?? []) {
      const needle = normalizeText(targetWord);
      if (needle.length < 2 || seen.has(needle)) continue;
      if (joinedLower.includes(needle)) {
        seen.add(needle);
        score += 1;
      }
    }
  }

  return score;
}

/**
 * Picks a clearly matching guide from OCR words (requires >= 2 distinct keyword
 * hits and a strict lead over the runner-up so ambiguous screens never guess).
 */
export function detectScreenGuide(
  words: readonly OcrWord[],
  guides: readonly Guide[]
): Guide | null {
  const joinedLower = normalizeText(words.map((w) => w.text).join(" "));
  if (!joinedLower) return null;

  let bestGuide: Guide | null = null;
  let bestScore = 0;
  let runnerUpScore = 0;

  for (const guide of guides) {
    const score = scoreGuideAgainstScreen(joinedLower, guide);
    if (score > bestScore) {
      runnerUpScore = bestScore;
      bestScore = score;
      bestGuide = guide;
    } else if (score > runnerUpScore) {
      runnerUpScore = score;
    }
  }

  if (!bestGuide || bestScore < 2 || bestScore === runnerUpScore) {
    return null;
  }

  return bestGuide;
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

/** True when an AI-chosen button label looks like a money/payment action. */
export function isPaymentTargetWord(word: string | null | undefined): boolean {
  if (!word) return false;
  return PAYMENT_TARGET_PATTERN.test(word);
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
