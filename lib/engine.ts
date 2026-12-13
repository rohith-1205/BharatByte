/**
 * Pure BharatByte conversation state machine supporting multiple fixed guides
 * and an optional post-rule LLM interpretation fallback.
 * Safety checks, redaction, and deterministic rules always run first.
 */
import { detectCommand, type Command } from "@/lib/commands";
import {
  isPlausibleGuideStart,
  MIN_LLM_START_CONFIDENCE,
} from "@/lib/guideGuard";
import {
  getAllGuides,
  getGuideById,
  getStep,
  swiggyChangeAddressGuide,
} from "@/lib/guides";
import {
  InterpretOutputSchema,
  type GuideSummary,
  type InterpretOutput,
  type InterpretRequestPayload,
} from "@/lib/interpretSchema";
import { matchAny, scorePhraseMatch } from "@/lib/matcher";
import {
  MESSAGES,
  formatEitherOrClarify,
  formatGenericCompletion,
  formatSafetyReply,
  formatScreenConfirmReply,
} from "@/lib/messages";
import { normalize } from "@/lib/normalize";
import {
  detectQuestionLang,
  detectUtteranceLangSignal,
} from "@/lib/questionLang";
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
  guideLang?: Lang | null;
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

export type RouteDecisionReason = "rule" | "AI" | "guard-rejected";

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
  needsLlmAssist?: boolean;
  usedAiAssist?: boolean;
  routeReason?: RouteDecisionReason;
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
    guideLang: null,
    guideId: null,
    stepIndex: 0,
    failCount: 0,
    mismatchCount: 0,
    pendingLang: null,
    pendingLangCount: 0,
  };
}

function effectiveGuideLang(guide: Guide, fallbackLang: Lang): Lang {
  if (guide.source === "family" && guide.languages?.[0]) {
    return guide.languages[0];
  }
  return fallbackLang;
}
function getActiveGuide(guideId: string | null): Guide {
  return getGuideById(guideId) ?? swiggyChangeAddressGuide;
}

function getStepAt(guide: Guide, stepIndex: number): GuideStep {
  const clamped = Math.max(0, Math.min(stepIndex, guide.steps.length - 1));
  return guide.steps[clamped];
}

function getCompletionScreen(guide: Guide): ScreenName {
  if (guide.source === "family") return "real_app";
  if (guide.app_id === "whatsapp") return "wa_calling";
  if (guide.app_id === "uber") return "uber_booked";
  if (guide.app_id === "swiggy") return "saved";
  return "real_app";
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

export interface ScreenMatchCandidate {
  stepIndex: number;
  hits: number;
  exactHits: number;
  totalRatio: number;
}

export function findBestScreenMatch(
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

/**
 * Detects Tamil or Devanagari script directly from characters typed/recognised,
 * requiring at least 2 script code points so isolated marks never flip language.
 */
export function detectScriptLang(text: string): Lang | null {
  let tamil = 0, devanagari = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x0b80 && code <= 0x0bff) tamil += 1;
    else if (code >= 0x0900 && code <= 0x097f) devanagari += 1;
  }
  if (tamil < 2 && devanagari < 2) return null;
  return tamil >= devanagari ? "ta" : "hi";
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

function executeCommand(
  baseState: EngineState,
  activeGuide: Guide,
  command: Command,
  replyLang: Lang
): EngineResult {
  const lang =
    command === "exit" || !baseState.guideId
      ? replyLang
      : effectiveGuideLang(activeGuide, baseState.guideLang ?? replyLang);

  if (command === "exit") {
    return {
      state: {
        ...baseState,
        mode: "idle",
        guideLang: null,
        guideId: null,
        stepIndex: 0,
        mismatchCount: 0,
      },
      reply: {
        text: MESSAGES.exitTask[lang],
        lang,
        kind: "clarify",
      },
      highlightTarget: null,
      screen: "phone_home",
      showTextFallback: false,
    };
  }

  if (command === "call") {
    const meta = stepMetaForState(baseState);
    return {
      state: baseState,
      reply: {
        text: MESSAGES.callUnknownContactPrompt[lang],
        lang,
        kind: "clarify",
      },
      highlightTarget: meta.highlightTarget,
      screen: meta.screen,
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

  // While in safety alert mode, never let "done"/"repeat"/etc. bypass the warning.
  if (baseState.mode === "safety") {
    return {
      state: baseState,
      reply: {
        text: formatSafetyReply(lang, null),
        lang,
        kind: "safety",
      },
      highlightTarget: null,
      screen: null,
      showTextFallback: false,
    };
  }

  // When idle with no active guide chosen yet, do not silently jump into Swiggy steps.
  if (baseState.mode === "idle" && !baseState.guideId) {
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

  if (command === "done") {
    const nextIdx = baseState.stepIndex + 1;
    if (nextIdx >= activeGuide.steps.length) {
      const nextState: EngineState = {
        ...baseState,
        guideId: activeGuide.guide_id,
        guideLang: lang,
        mode: "done",
        mismatchCount: 0,
      };
      const doneText =
        activeGuide.source === "family"
          ? formatGenericCompletion(
              lang,
              activeGuide.title[lang],
              activeGuide.app_name ?? activeGuide.app_id
            )
          : MESSAGES.successDone[lang];
      return {
        state: nextState,
        reply: {
          text: doneText,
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

  // Fallback unreachable for exhaustive Command union; preserve handoff safety net.
  return {
    state: { ...baseState, mode: "handoff" },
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

/**
 * Builds the sanitized guide summary sent to /api/interpret.
 */
export function buildGuideSummaries(lang: Lang): GuideSummary[] {
  return getAllGuides().map((guide) => ({
    guide_id: guide.guide_id,
    title: guide.title[lang] ?? guide.title.en ?? "",
    start_phrases: guide.start_phrases,
    steps: guide.steps.map((step) => ({
      step_id: step.step_id,
      screen: step.screen,
      expected_screen_keywords: step.expected_screen_keywords,
      instruction: step.instruction_text.en,
    })),
  }));
}

/**
 * Processes one user utterance deterministically following the exact 7-step order.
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
    const retryLang =
      state.mode === "guiding" || state.mode === "awaiting_screen"
        ? (state.guideLang ?? state.lang)
        : state.lang;
    const nextState: EngineState = {
      ...state,
      failCount: nextFailCount,
    };
    const meta = stepMetaForState(nextState);
    return {
      state: nextState,
      reply: {
        text: MESSAGES.retryLowConfidence[retryLang],
        lang: retryLang,
        kind: "retry",
      },
      highlightTarget: meta.highlightTarget,
      screen: meta.screen,
      showTextFallback: nextFailCount >= 2,
    };
  }

  // Keep saved preferred app/UI language (state.lang) on the 2-in-a-row rule.
  // Outside active guides, reply immediately in detectQuestionLang(text, pref, sttLang);
  // inside active guides, keep the guide's language unless 2 consecutive turns switch it.
  const inActiveGuide =
    state.mode === "guiding" || state.mode === "awaiting_screen";
  const langSignal = detectUtteranceLangSignal(text, detectedLang);
  const prefResolution = resolvePreferredLanguage(state, langSignal);
  const currentGuideForLang = getActiveGuide(state.guideId);
  const currentGuideLang = inActiveGuide
    ? effectiveGuideLang(currentGuideForLang, state.guideLang ?? state.lang)
    : prefResolution.lang;
  const guideLangResolution =
    inActiveGuide && currentGuideLang !== state.lang
      ? resolvePreferredLanguage(
          { ...state, lang: currentGuideLang },
          langSignal
        )
      : prefResolution;
  const switchedActiveGuide =
    inActiveGuide && guideLangResolution.lang !== currentGuideLang;
  const activeGuideLang = inActiveGuide
    ? effectiveGuideLang(
        currentGuideForLang,
        switchedActiveGuide ? guideLangResolution.lang : currentGuideLang
      )
    : null;
  const replyLang = inActiveGuide
    ? activeGuideLang!
    : detectQuestionLang(text, prefResolution.lang, detectedLang);
  const baseState: EngineState = {
    ...state,
    lang: prefResolution.lang,
    guideLang: activeGuideLang,
    pendingLang: inActiveGuide
      ? guideLangResolution.pendingLang
      : prefResolution.pendingLang,
    pendingLangCount: inActiveGuide
      ? guideLangResolution.pendingLangCount
      : prefResolution.pendingLangCount,
    failCount: 0,
  };

  // 3. Deterministic situational safety check (runs before commands/guides/LLM).
  const safety = checkSafety(text);
  if (safety.risky) {
    const nextState: EngineState = {
      ...baseState,
      mode: "safety",
    };
    return {
      state: nextState,
      reply: {
        text: formatSafetyReply(replyLang, safety.reason),
        lang: replyLang,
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

  // If the user is answering "What do you see?" (awaiting_screen) or said "stuck" while
  // naming >= 2 screen keywords, match the screen first so words like "Select" in
  // "Select your location" are not misread as the "done" command ("selected").
  if (
    baseState.mode !== "idle" &&
    (command === "stuck" ||
      (baseState.mode === "awaiting_screen" &&
        command !== "exit" &&
        command !== "help"))
  ) {
    const describedScreen = findBestScreenMatch(text, activeGuide);
    if (describedScreen && describedScreen.hits >= 2) {
      const guideLang = effectiveGuideLang(activeGuide, replyLang);
      const matchedStep = getStepAt(activeGuide, describedScreen.stepIndex);
      return {
        state: {
          ...baseState,
          guideLang,
          guideId: activeGuide.guide_id,
          mode: "guiding",
          stepIndex: describedScreen.stepIndex,
          mismatchCount: 0,
        },
        reply: {
          text: formatScreenConfirmReply(
            guideLang,
            matchedStep.screen,
            matchedStep.instruction_text[guideLang]
          ),
          lang: guideLang,
          kind: "confirm",
        },
        highlightTarget: matchedStep.target,
        screen: matchedStep.screen,
        showTextFallback: false,
      };
    }
  }

  if (
    command &&
    !(
      command === "exit" &&
      baseState.mode === "idle" &&
      detectGuide(text).length > 0
    )
  ) {
    return executeCommand(baseState, activeGuide, command, replyLang);
  }

  // Keep safety mode active until acknowledged or escalated to family help/exit.
  if (baseState.mode === "safety") {
    return {
      state: baseState,
      reply: {
        text: formatSafetyReply(replyLang, null),
        lang: replyLang,
        kind: "safety",
      },
      highlightTarget: null,
      screen: null,
      showTextFallback: false,
    };
  }

  // 5. Idle or post-completion mode: route across all guides using detectGuide(text).
  if (baseState.mode === "idle" || baseState.mode === "done") {
    const matches = detectGuide(text);

    if (matches.length === 0) {
      return {
        state: {
          ...baseState,
          mode: "idle",
          guideLang: null,
          guideId: null,
          stepIndex: 0,
          mismatchCount: 0,
        },
        reply: {
          text: MESSAGES.idleClarifyAll[replyLang],
          lang: replyLang,
          kind: "clarify",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
        needsLlmAssist: true,
      };
    }

    if (matches.length >= 2 && matches[0].score - matches[1].score < 0.15) {
      return {
        state: {
          ...baseState,
          mode: "idle",
          guideLang: null,
          guideId: null,
          stepIndex: 0,
          mismatchCount: 0,
        },
        reply: {
          text: formatEitherOrClarify(
            replyLang,
            matches[0].guide.guide_id,
            matches[1].guide.guide_id
          ),
          lang: replyLang,
          kind: "clarify",
        },
        highlightTarget: null,
        screen: null,
        showTextFallback: false,
        needsLlmAssist: true,
      };
    }

    const chosenGuide = matches[0].guide;
    const guideLang = effectiveGuideLang(chosenGuide, replyLang);
    const firstStep = getStepAt(chosenGuide, 0);
    const nextState: EngineState = {
      ...baseState,
      guideLang,
      mode: "guiding",
      guideId: chosenGuide.guide_id,
      stepIndex: 0,
      mismatchCount: 0,
    };
    return {
      state: nextState,
      reply: {
        text: firstStep.instruction_text[guideLang],
        lang: guideLang,
        kind: "instruction",
      },
      highlightTarget: firstStep.target,
      screen: firstStep.screen,
      showTextFallback: false,
    };
  }

  // 6. Screen recovery strictly within the active guide's steps.
  const screenMatch = findBestScreenMatch(text, activeGuide);
  const guideLang = effectiveGuideLang(activeGuide, replyLang);
  if (
    baseState.mode === "awaiting_screen" ||
    clearlyDescribesScreen(text, screenMatch)
  ) {
    if (screenMatch) {
      const matchedStep = getStepAt(activeGuide, screenMatch.stepIndex);
      const nextState: EngineState = {
        ...baseState,
        guideLang,
        guideId: activeGuide.guide_id,
        mode: "guiding",
        stepIndex: screenMatch.stepIndex,
        mismatchCount: 0,
      };
      return {
        state: nextState,
        reply: {
          text: formatScreenConfirmReply(
            guideLang,
            matchedStep.screen,
            matchedStep.instruction_text[guideLang]
          ),
          lang: guideLang,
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
        guideLang,
        mode: "handoff",
        mismatchCount: nextMismatchCount,
      };
      return {
        state: nextState,
        reply: {
          text: MESSAGES.screenMismatchHandoff[guideLang],
          lang: guideLang,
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
      guideLang,
      mismatchCount: nextMismatchCount,
    };
    return {
      state: nextState,
      reply: {
        text: MESSAGES.screenMismatchClarify[guideLang],
        lang: guideLang,
        kind: "clarify",
      },
      highlightTarget: currentStep.target,
      screen: currentStep.screen,
      showTextFallback: false,
      needsLlmAssist: true,
    };
  }

  // 7. Default fallback: clarify with current step instruction again.
  const currentStep = getStepAt(activeGuide, baseState.stepIndex);
  return {
    state: {
      ...baseState,
      guideLang,
    },
    reply: {
      text: currentStep.instruction_text[guideLang],
      lang: guideLang,
      kind: "clarify",
    },
    highlightTarget: currentStep.target,
    screen: currentStep.screen,
    showTextFallback: false,
    needsLlmAssist: true,
  };
}

/**
 * Applies a validated LLM classification result strictly onto fixed JSON guides and commands.
 * Requires confidence >= 0.75 and an utterance anchor match (isPlausibleGuideStart)
 * before starting any guide from start_task; rejects low-confidence or ungrounded matches.
 */
export function applyLlmInterpretation(
  stateAfterRules: EngineState,
  rawOutput: unknown,
  rawText = "",
  replyLangOverride?: Lang
): EngineResult | null {
  const parsed = InterpretOutputSchema.safeParse(rawOutput);
  if (!parsed.success) return null;

  const data: InterpretOutput = parsed.data;
  if (data.confidence < 0.6 || data.intent === "other") {
    return null;
  }

  const lang = replyLangOverride ?? stateAfterRules.guideLang ?? stateAfterRules.lang;

  if (data.intent === "start_task" && data.guide_id) {
    if (data.confidence < MIN_LLM_START_CONFIDENCE) return null;
    const guide = getGuideById(data.guide_id);
    if (!guide) return null;
    if (!isPlausibleGuideStart(rawText, guide)) return null;

    const guideLang = effectiveGuideLang(guide, lang);
    const firstStep = getStepAt(guide, 0);
    return {
      state: {
        ...stateAfterRules,
        guideLang,
        mode: "guiding",
        guideId: guide.guide_id,
        stepIndex: 0,
        mismatchCount: 0,
      },
      reply: {
        text: firstStep.instruction_text[guideLang],
        lang: guideLang,
        kind: "instruction",
      },
      highlightTarget: firstStep.target,
      screen: firstStep.screen,
      showTextFallback: false,
      usedAiAssist: true,
    };
  }

  if (data.intent === "command" && data.command) {
    const activeGuide = getActiveGuide(stateAfterRules.guideId);
    const cmdResult = executeCommand(stateAfterRules, activeGuide, data.command, lang);
    return {
      ...cmdResult,
      usedAiAssist: true,
    };
  }

  if (data.intent === "describe_screen" && data.matched_step_id) {
    const activeGuide = getActiveGuide(
      data.guide_id ?? stateAfterRules.guideId
    );
    const matchedStep = getStep(activeGuide, data.matched_step_id);
    if (!matchedStep) return null;

    const guideLang = effectiveGuideLang(activeGuide, lang);
    const matchedIdx = activeGuide.steps.findIndex(
      (s) => s.step_id === matchedStep.step_id
    );
    return {
      state: {
        ...stateAfterRules,
        guideLang,
        guideId: activeGuide.guide_id,
        mode: "guiding",
        stepIndex: matchedIdx >= 0 ? matchedIdx : 0,
        mismatchCount: 0,
      },
      reply: {
        text: formatScreenConfirmReply(
          guideLang,
          matchedStep.screen,
          matchedStep.instruction_text[guideLang]
        ),
        lang: guideLang,
        kind: "confirm",
      },
      highlightTarget: matchedStep.target,
      screen: matchedStep.screen,
      showTextFallback: false,
      usedAiAssist: true,
    };
  }

  return null;
}

export type InterpretFn = (
  payload: InterpretRequestPayload
) => Promise<unknown | null>;

/**
 * Runs deterministic rules first (redaction, safety, commands, router, screen match),
 * and calls the optional LLM interpreter ONLY when rules need assistance.
 */
export async function handleUtteranceWithAssist(
  state: EngineState,
  rawText: string,
  confidence: number,
  detectedLang: Lang | null = null,
  interpretFn?: InterpretFn
): Promise<EngineResult> {
  const ruleResult = handleUtterance(state, rawText, confidence, detectedLang);

  if (!ruleResult.needsLlmAssist || !interpretFn) {
    return { ...ruleResult, usedAiAssist: false, routeReason: "rule" };
  }

  const activeGuide = getActiveGuide(ruleResult.state.guideId);
  const currentStep = getStepAt(activeGuide, ruleResult.state.stepIndex);
  const safeText = redact(rawText).trim();
  let guardRejected = false;

  try {
    const llmOutput = await interpretFn({
      text: safeText,
      lang: ruleResult.reply.lang,
      activeGuideId: ruleResult.state.guideId,
      currentStepId: ruleResult.state.mode === "idle" ? null : currentStep.step_id,
      currentStepInstruction:
        ruleResult.state.mode === "idle" ? null : currentStep.instruction_text.en,
      guides: buildGuideSummaries(ruleResult.reply.lang),
    });

    if (llmOutput) {
      const parsedLlm = InterpretOutputSchema.safeParse(llmOutput);
      if (
        parsedLlm.success &&
        parsedLlm.data.intent === "start_task" &&
        parsedLlm.data.guide_id &&
        parsedLlm.data.confidence >= MIN_LLM_START_CONFIDENCE
      ) {
        const candidateGuide = getGuideById(parsedLlm.data.guide_id);
        if (candidateGuide && !isPlausibleGuideStart(safeText, candidateGuide)) {
          guardRejected = true;
        }
      }

      const applied = applyLlmInterpretation(
        ruleResult.state,
        llmOutput,
        safeText,
        ruleResult.reply.lang
      );
      if (applied) {
        return { ...applied, routeReason: "AI" };
      }
    }
  } catch {
    // Keep rule-based clarify reply cleanly on any interpreter error.
  }

  return {
    ...ruleResult,
    usedAiAssist: false,
    routeReason: guardRejected ? "guard-rejected" : "rule",
  };
}
