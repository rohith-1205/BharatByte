/**
 * Pure BharatByte conversation state machine supporting multiple fixed guides.
 * Contains zero React or browser APIs so every transition is deterministic and testable.
 */
import { detectCommand } from "@/lib/commands";
import { getGuideById, swiggyChangeAddressGuide } from "@/lib/guides";
import { matchAny, scorePhraseMatch } from "@/lib/matcher";
import {
  MESSAGES,
  formatEitherOrClarify,
  formatSafetyReply,
  formatScreenConfirmReply,
} from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import { redact } from "@/lib/redact";
import { detectGuide } from "@/lib/router";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import type { Guide, GuideStep, Lang, ScreenName } from "@/lib/types";

export type EngineMode =
  | "idle"
  | "guiding"
  | "awaiting_screen"
  | "safety"
  | "handoff"
  | "done";

export interface EngineState {
  mode: EngineMode;
  lang: Lang;
  guideId: string | null;
  stepIndex: number;
  failCount: number;
  mismatchCount: number;
  pendingLang?: Lang | null;
  pendingLangCount?: number;
}

export type ReplyKind =
  | "instruction"
  | "confirm"
  | "retry"
  | "safety"
  | "handoff"
  | "success"
  | "clarify";

export interface EngineResult {
  state: EngineState;
  reply: {
    text: string;
    lang: Lang;
    kind: ReplyKind;
  };
  highlightTarget: string | null;
  screen: string | null;
  showTextFallback: boolean;
  safetyReason?: SafetyReason | null;
}

const SCREEN_DESCRIPTION_CUES = [
  "i see",
  "it shows",
  "showing",
  "on screen",
  "on the screen",
  "button",
  "buttons",
  "screen",
  "தெரிகிறது",
  "பட்டன்",
  "திரை",
  "दिख रहा",
  "बटन",
  "स्क्रीन",
];

/**
 * Creates a clean initial state for a given language.
 */
export function createInitialState(lang: Lang = "en"): EngineState {
  return {
    mode: "idle",
    lang,
    guideId: null,
    stepIndex: 0,
    failCount: 0,
    mismatchCount: 0,
    pendingLang: null,
    pendingLangCount: 0,
  };
}

function getActiveGuide(guideId: string | null): Guide {
  return getGuideById(guideId) ?? swiggyChangeAddressGuide;
}

function getStepAt(guide: Guide, stepIndex: number): GuideStep {
  const clamped = Math.max(0, Math.min(stepIndex, guide.steps.length - 1));
  return guide.steps[clamped];
}

function getCompletionScreen(guide: Guide): ScreenName {
  if (guide.app_id === "whatsapp") return "wa_calling";
  if (guide.app_id === "uber") return "uber_booked";
  return "saved";
}

function stepMetaForState(state: EngineState): {
  highlightTarget: string | null;
  screen: string | null;
} {
  if (state.mode === "idle") {
    return { highlightTarget: null, screen: null };
  }
  const guide = getActiveGuide(state.guideId);
  if (state.mode === "done") {
    return { highlightTarget: null, screen: getCompletionScreen(guide) };
  }
  if (state.mode === "safety" || state.mode === "handoff") {
    return { highlightTarget: null, screen: null };
  }
  const step = getStepAt(guide, state.stepIndex);
  return { highlightTarget: step.target, screen: step.screen };
}

interface ScreenMatchCandidate {
  stepIndex: number;
  hits: number;
  exactHits: number;
  totalRatio: number;
}

function findBestScreenMatch(
  text: string,
  guide: Guide
): ScreenMatchCandidate | null {
  const normText = normalize(text);
  if (!normText) return null;

  let best: ScreenMatchCandidate | null = null;

  guide.steps.forEach((step, idx) => {
    let hits = 0;
    let exactHits = 0;
    let totalRatio = 0;

    for (const keyword of step.expected_screen_keywords) {
      const keywordLen = Array.from(normalize(keyword)).length;
      const ratioLimit = keywordLen <= 4 ? 0 : 0.25;
      const score = scorePhraseMatch(normText, keyword, ratioLimit);
      if (score) {
        hits += 1;
        if (score.distance === 0) exactHits += 1;
        totalRatio += score.ratio;
      }
    }

    if (hits === 0) return;

    const candidate: ScreenMatchCandidate = {
      stepIndex: idx,
      hits,
      exactHits,
      totalRatio,
    };

    if (
      !best ||
      candidate.hits > best.hits ||
      (candidate.hits === best.hits && candidate.exactHits > best.exactHits) ||
      (candidate.hits === best.hits &&
        candidate.exactHits === best.exactHits &&
        candidate.totalRatio < best.totalRatio)
    ) {
      best = candidate;
    }
  });

  return best;
}

function clearlyDescribesScreen(
  text: string,
  match: ScreenMatchCandidate | null
): boolean {
  if (!match) return false;
  if (match.hits >= 2) return true;
  return matchAny(text, SCREEN_DESCRIPTION_CUES) !== null && match.hits >= 1;
}

function resolvePreferredLanguage(
  state: EngineState,
  detectedLang: Lang | null | undefined
): {
  lang: Lang;
  pendingLang: Lang | null;
  pendingLangCount: number;
} {
  if (!detectedLang) {
    return {
      lang: state.lang,
      pendingLang: state.pendingLang ?? null,
      pendingLangCount: state.pendingLangCount ?? 0,
    };
  }

  if (detectedLang === state.lang) {
    return { lang: state.lang, pendingLang: null, pendingLangCount: 0 };
  }

  const nextCount =
    state.pendingLang === detectedLang ? (state.pendingLangCount ?? 0) + 1 : 1;

  if (nextCount >= 2) {
    return { lang: detectedLang, pendingLang: null, pendingLangCount: 0 };
  }

  return {
    lang: state.lang,
    pendingLang: detectedLang,
    pendingLangCount: nextCount,
  };
}

/**
 * Processes one user utterance deterministically following the exact 7-step order:
 * 1. Redact 4-8 digit numbers
 * 2. Handle empty / low-confidence retry
 * 3. Check situational safety rules
 * 4. Check multilingual commands
 * 5. Route idle utterances across all guides (clear match, either-or clarify, or all-apps clarify)
 * 6. Handle screen recovery strictly within the active guide's steps
 * 7. Fall back to clarifying with the current step instruction
 * Keeps replying in state.lang and switches only after two clear turns in another detectedLang.
 */
export function handleUtterance(
  state: EngineState,
  rawText: string,
  confidence: number,
  detectedLang: Lang | null = null
): EngineResult {
  // 1. Always redact 4-8 digit numbers first.
  const text = redact(rawText);

  // 2. Empty or low-confidence speech retry.
  if (!text.trim() || confidence < 0.5) {
    const nextFailCount = state.failCount + 1;
    const nextState: EngineState = {
      ...state,
      failCount: nextFailCount,
    };
    const meta = stepMetaForState(nextState);
    return {
      state: nextState,
      reply: {
        text: MESSAGES.retryLowConfidence[state.lang],
        lang: state.lang,
        kind: "retry",
      },
      highlightTarget: meta.highlightTarget,
      screen: meta.screen,
      showTextFallback: nextFailCount >= 2,
    };
  }

  // Clear audio resets consecutive failCount and evaluates 2-turn language switching.
  const langResolution = resolvePreferredLanguage(state, detectedLang);
  const lang = langResolution.lang;
  const baseState: EngineState = {
    ...state,
    lang,
    pendingLang: langResolution.pendingLang,
    pendingLangCount: langResolution.pendingLangCount,
    failCount: 0,
  };

  // 3. Deterministic situational safety check (runs before commands/guides).
  const safety = checkSafety(text);
  if (safety.risky) {
    const nextState: EngineState = {
      ...baseState,
      mode: "safety",
    };
    return {
      state: nextState,
      reply: {
        text: formatSafetyReply(lang, safety.reason),
        lang,
        kind: "safety",
      },
      highlightTarget: null,
      screen: null,
      showTextFallback: false,
      safetyReason: safety.reason,
    };
  }

  const activeGuide = getActiveGuide(baseState.guideId);

  // 4. Multilingual command detection.
  const command = detectCommand(text);
  if (command) {
    if (command === "done") {
      const nextIdx = baseState.stepIndex + 1;
      if (nextIdx >= activeGuide.steps.length) {
        const nextState: EngineState = {
          ...baseState,
          guideId: activeGuide.guide_id,
          mode: "done",
          mismatchCount: 0,
        };
        return {
          state: nextState,
          reply: {
            text: MESSAGES.successDone[lang],
            lang,
            kind: "success",
          },
          highlightTarget: null,
          screen: getCompletionScreen(activeGuide),
          showTextFallback: false,
        };
      }

      const nextStep = getStepAt(activeGuide, nextIdx);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: "guiding",
        stepIndex: nextIdx,
        mismatchCount: 0,
      };
      return {
        state: nextState,
        reply: {
          text: nextStep.instruction_text[lang],
          lang,
          kind: "instruction",
        },
        highlightTarget: nextStep.target,
        screen: nextStep.screen,
        showTextFallback: false,
      };
    }

    if (command === "repeat") {
      const step = getStepAt(activeGuide, baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: baseState.mode === "idle" ? "guiding" : baseState.mode,
      };
      return {
        state: nextState,
        reply: {
          text: step.instruction_text[lang],
          lang,
          kind: "instruction",
        },
        highlightTarget: step.target,
        screen: step.screen,
        showTextFallback: false,
      };
    }

    if (command === "simplify") {
      const step = getStepAt(activeGuide, baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: baseState.mode === "idle" ? "guiding" : baseState.mode,
      };
      return {
        state: nextState,
        reply: {
          text: step.simple_text[lang],
          lang,
          kind: "instruction",
        },
        highlightTarget: step.target,
        screen: step.screen,
        showTextFallback: false,
      };
    }

    if (command === "back") {
      const prevIdx = Math.max(0, baseState.stepIndex - 1);
      const prevStep = getStepAt(activeGuide, prevIdx);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: "guiding",
        stepIndex: prevIdx,
        mismatchCount: 0,
      };
      return {
        state: nextState,
        reply: {
          text: prevStep.instruction_text[lang],
          lang,
          kind: "instruction",
        },
        highlightTarget: prevStep.target,
        screen: prevStep.screen,
        showTextFallback: false,
      };
    }

    if (command === "stuck") {
      const step = getStepAt(activeGuide, baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: "awaiting_screen",
      };
      return {
        state: nextState,
        reply: {
          text: MESSAGES.stuckPrompt[lang],
          lang,
          kind: "clarify",
        },
        highlightTarget: step.target,
        screen: step.screen,
        showTextFallback: false,
      };
    }

    if (command === "help") {
      const nextState: EngineState = {
        ...baseState,
        mode: "handoff",
      };
      return {
        state: nextState,
        reply: {
          text: MESSAGES.handoffMessage[lang],
          lang,
          kind: "handoff",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
      };
    }
  }

  // 5. Idle mode: route across all guides using detectGuide(text).
  if (baseState.mode === "idle") {
    const matches = detectGuide(text);

    if (matches.length === 0) {
      return {
        state: baseState,
        reply: {
          text: MESSAGES.idleClarifyAll[lang],
          lang,
          kind: "clarify",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
      };
    }

    if (matches.length >= 2 && matches[0].score - matches[1].score < 0.15) {
      return {
        state: baseState,
        reply: {
          text: formatEitherOrClarify(
            lang,
            matches[0].guide.guide_id,
            matches[1].guide.guide_id
          ),
          lang,
          kind: "clarify",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
      };
    }

    const chosenGuide = matches[0].guide;
    const firstStep = getStepAt(chosenGuide, 0);
    const nextState: EngineState = {
      ...baseState,
      mode: "guiding",
      guideId: chosenGuide.guide_id,
      stepIndex: 0,
      mismatchCount: 0,
    };
    return {
      state: nextState,
      reply: {
        text: firstStep.instruction_text[lang],
        lang,
        kind: "instruction",
      },
      highlightTarget: firstStep.target,
      screen: firstStep.screen,
      showTextFallback: false,
    };
  }

  // 6. Screen recovery strictly within the active guide's steps.
  const screenMatch = findBestScreenMatch(text, activeGuide);
  if (
    baseState.mode === "awaiting_screen" ||
    clearlyDescribesScreen(text, screenMatch)
  ) {
    if (screenMatch) {
      const matchedStep = getStepAt(activeGuide, screenMatch.stepIndex);
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        mode: "guiding",
        stepIndex: screenMatch.stepIndex,
        mismatchCount: 0,
      };
      return {
        state: nextState,
        reply: {
          text: formatScreenConfirmReply(
            lang,
            matchedStep.screen,
            matchedStep.instruction_text[lang]
          ),
          lang,
          kind: "confirm",
        },
        highlightTarget: matchedStep.target,
        screen: matchedStep.screen,
        showTextFallback: false,
      };
    }

    const nextMismatchCount = baseState.mismatchCount + 1;
    if (nextMismatchCount >= 2) {
      const nextState: EngineState = {
        ...baseState,
        mode: "handoff",
        mismatchCount: nextMismatchCount,
      };
      return {
        state: nextState,
        reply: {
          text: MESSAGES.screenMismatchHandoff[lang],
          lang,
          kind: "handoff",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
      };
    }

    const currentStep = getStepAt(activeGuide, baseState.stepIndex);
    const nextState: EngineState = {
      ...baseState,
      mismatchCount: nextMismatchCount,
    };
    return {
      state: nextState,
      reply: {
        text: MESSAGES.screenMismatchClarify[lang],
        lang,
        kind: "clarify",
      },
      highlightTarget: currentStep.target,
      screen: currentStep.screen,
      showTextFallback: false,
    };
  }

  // 7. Default fallback: clarify with current step instruction again.
  const currentStep = getStepAt(activeGuide, baseState.stepIndex);
  return {
    state: baseState,
    reply: {
      text: currentStep.instruction_text[lang],
      lang,
      kind: "clarify",
    },
    highlightTarget: currentStep.target,
    screen: currentStep.screen,
    showTextFallback: false,
  };
}
