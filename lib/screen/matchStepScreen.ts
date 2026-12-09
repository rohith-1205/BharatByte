/**
 * Pure screenshot step-matching helper for on-device ScreenHelp.
 * Compares OCR words ONLY against the current step (stay on step if target found)
 * and the immediate next step (advance exactly 1 step if next step's button or
 * screen words prove the current step is complete). Never skips 2+ steps or jumps back,
 * and never guesses on "multiple" matches.
 */
import type { GuideStepV2 } from "@/lib/contracts/guide";
import type { ScreenMatch } from "@/lib/contracts/screen";
import { normalize } from "@/lib/normalize";
import { findTarget } from "@/lib/screen/findTarget";
import type { OcrDetectedWord } from "@/lib/screen/ocr";
import type { Guide } from "@/lib/types";

export interface StepScreenDecision {
  outcome: "current" | "next" | "neither";
  targetStepIndex: number;
  match: ScreenMatch;
}

function countKeywordHits(
  normalizedOcr: string,
  keywords: string[]
): number {
  let hits = 0;
  for (const kw of keywords) {
    const normKw = normalize(kw);
    if (normKw && normalizedOcr.includes(normKw)) {
      hits += 1;
    }
  }
  return hits;
}

/**
 * Evaluates OCR words strictly against the current step and the next step.
 */
export function matchStepScreen(
  words: OcrDetectedWord[],
  guide: Guide,
  currentStepIndex: number,
  blackedOutCount: number,
  ms: number
): StepScreenDecision {
  const safeIndex = Math.max(0, Math.min(currentStepIndex, guide.steps.length - 1));
  const currentStep = guide.steps[safeIndex];

  if (words.length === 0) {
    return {
      outcome: "neither",
      targetStepIndex: safeIndex,
      match: {
        status: "no_text",
        confidence: 0,
        blackedOutCount,
        ms,
      },
    };
  }

  // 1. Check the CURRENT step's target_words.
  const currentTargets = (currentStep as GuideStepV2).target_words ?? [];
  const currentFind =
    currentTargets.length > 0
      ? findTarget(words, currentTargets)
      : { status: "not_found" as const, confidence: 0 };

  if (currentFind.status === "multiple") {
    return {
      outcome: "neither",
      targetStepIndex: safeIndex,
      match: {
        status: "multiple",
        confidence: 0,
        blackedOutCount,
        ms,
      },
    };
  }

  if (currentFind.status === "found" && currentFind.box) {
    return {
      outcome: "current",
      targetStepIndex: safeIndex,
      match: {
        ...currentFind,
        blackedOutCount,
        ms,
      },
    };
  }

  // 2. Check the IMMEDIATE NEXT step ONLY (button target_words OR screen keywords).
  const nextIndex = safeIndex + 1;
  if (nextIndex < guide.steps.length) {
    const nextStep = guide.steps[nextIndex];
    const nextTargets = (nextStep as GuideStepV2).target_words ?? [];
    const nextFind =
      nextTargets.length > 0
        ? findTarget(words, nextTargets)
        : { status: "not_found" as const, confidence: 0 };

    if (nextFind.status === "multiple") {
      return {
        outcome: "neither",
        targetStepIndex: safeIndex,
        match: {
          status: "multiple",
          confidence: 0,
          blackedOutCount,
          ms,
        },
      };
    }

    const ocrNorm = normalize(words.map((w) => w.text).join(" "));
    const nextKeywords = nextStep.expected_screen_keywords ?? [];
    const keywordThreshold = nextKeywords.length === 1 ? 1 : 2;
    const keywordHits = countKeywordHits(ocrNorm, nextKeywords);
    const nextScreenMatched =
      nextKeywords.length > 0 && keywordHits >= keywordThreshold;

    if ((nextFind.status === "found" && nextFind.box) || nextScreenMatched) {
      return {
        outcome: "next",
        targetStepIndex: nextIndex,
        match: {
          ...nextFind,
          blackedOutCount,
          ms,
        },
      };
    }
  }

  // 3. Neither current nor next step proved a match; stay on current step.
  return {
    outcome: "neither",
    targetStepIndex: safeIndex,
    match: {
      status: "not_found",
      confidence: 0,
      blackedOutCount,
      ms,
    },
  };
}
