/**
 * Pure BharatByte conversation state machine.
 * Contains zero React or browser APIs so every transition is deterministic and testable.
 */
import { detectCommand } from "@/lib/commands";
import { swiggyChangeAddressGuide } from "@/lib/guides";
import { matchAny, scorePhraseMatch } from "@/lib/matcher";
import {
  MESSAGES,
  formatSafetyReply,
  formatScreenConfirmReply,
} from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import { redact } from "@/lib/redact";
import { checkSafety, type SafetyReason } from "@/lib/safety";
import type { GuideStep, Lang } from "@/lib/types";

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
  stepIndex: number;
  failCount: number;
  mismatchCount: number;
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
    stepIndex: 0,
    failCount: 0,
    mismatchCount: 0,
  };
}

function getCurrentStep(stepIndex: number): GuideStep {
  const steps = swiggyChangeAddressGuide.steps;
  const clamped = Math.max(0, Math.min(stepIndex, steps.length - 1));
  return steps[clamped];
}

function stepMetaForState(state: EngineState): {
  highlightTarget: string | null;
  screen: string | null;
} {
  if (state.mode === "idle") {
    return { highlightTarget: null, screen: null };
  }
  if (state.mode === "done") {
    return { highlightTarget: null, screen: "saved" };
  }
  if (state.mode === "safety" || state.mode === "handoff") {
    return { highlightTarget: null, screen: null };
  }
  const step = getCurrentStep(state.stepIndex);
  return { highlightTarget: step.target, screen: step.screen };
}

interface ScreenMatchCandidate {
  stepIndex: number;
  hits: number;
  exactHits: number;
  totalRatio: number;
}

function findBestScreenMatch(text: string): ScreenMatchCandidate | null {
  const normText = normalize(text);
  if (!normText) return null;

  let best: ScreenMatchCandidate | null = null;

  swiggyChangeAddressGuide.steps.forEach((step, idx) => {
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

/**
 * Processes one user utterance deterministically following the exact 7-step order:
 * 1. Redact 4-8 digit numbers
 * 2. Handle empty / low-confidence retry
 * 3. Check situational safety rules
 * 4. Check multilingual commands
 * 5. Handle idle start phrases or clarification
 * 6. Handle screen recovery / mismatch escalation
 * 7. Fall back to clarifying with the current step instruction
 */
export function handleUtterance(
  state: EngineState,
  rawText: string,
  confidence: number
): EngineResult {
  const { lang } = state;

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
        text: MESSAGES.retryLowConfidence[lang],
        lang,
        kind: "retry",
      },
      highlightTarget: meta.highlightTarget,
      screen: meta.screen,
      showTextFallback: nextFailCount >= 2,
    };
  }

  // Clear audio resets consecutive failCount.
  const baseState: EngineState = {
    ...state,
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

  // 4. Multilingual command detection.
  const command = detectCommand(text);
  if (command) {
    if (command === "done") {
      const nextIdx = baseState.stepIndex + 1;
      if (nextIdx >= swiggyChangeAddressGuide.steps.length) {
        const nextState: EngineState = {
          ...baseState,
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
          screen: "saved",
          showTextFallback: false,
        };
      }

      const nextStep = getCurrentStep(nextIdx);
      const nextState: EngineState = {
        ...baseState,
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
      const step = getCurrentStep(baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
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
      const step = getCurrentStep(baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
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
      const prevStep = getCurrentStep(prevIdx);
      const nextState: EngineState = {
        ...baseState,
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
      const step = getCurrentStep(baseState.stepIndex);
      const nextState: EngineState = {
        ...baseState,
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

  // 5. Idle mode: look for guide start phrases.
  if (baseState.mode === "idle") {
    const started =
      matchAny(text, swiggyChangeAddressGuide.start_phrases) !== null;
    if (started) {
      const firstStep = getCurrentStep(0);
      const nextState: EngineState = {
        ...baseState,
        mode: "guiding",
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

    return {
      state: baseState,
      reply: {
        text: MESSAGES.idleClarify[lang],
        lang,
        kind: "clarify",
      },
      highlightTarget: null,
      screen: null,
      showTextFallback: false,
    };
  }

  // 6. Screen recovery when awaiting screen or when text clearly describes a screen.
  const screenMatch = findBestScreenMatch(text);
  if (
    baseState.mode === "awaiting_screen" ||
    clearlyDescribesScreen(text, screenMatch)
  ) {
    if (screenMatch) {
      const matchedStep = getCurrentStep(screenMatch.stepIndex);
      const nextState: EngineState = {
        ...baseState,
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

    const currentStep = getCurrentStep(baseState.stepIndex);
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
  const currentStep = getCurrentStep(baseState.stepIndex);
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
